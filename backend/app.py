import os
import re
import uuid
from datetime import date
from math import isfinite
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_file
from flask_cors import CORS
from pymongo import MongoClient
from pymongo.errors import PyMongoError
from pydantic import ValidationError
from werkzeug.utils import secure_filename

from workspace_ai import (
    WorkspaceAIConfigurationError,
    WorkspaceAIProviderError,
    WorkspaceAIUnavailableError,
    WorkspaceAITimeoutError,
    WorkspaceGenerationRequest,
    generate_workspace_draft,
)

load_dotenv()

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 15 * 1024 * 1024
configured_frontend_origins = os.getenv("FRONTEND_ORIGIN")
frontend_origins = (
    [origin.strip() for origin in configured_frontend_origins.split(",") if origin.strip()]
    if configured_frontend_origins
    else ["http://localhost:3000", "http://127.0.0.1:3000"]
)
CORS(app, origins=frontend_origins)

mongo = MongoClient(os.getenv("MONGO_URI", "mongodb://localhost:27017"), serverSelectionTimeoutMS=3000)
db = mongo[os.getenv("MONGO_DB", "shiftdesk")]
workspaces = db["workspaces"]
upload_dir = Path(os.getenv("UPLOAD_DIR", "./uploads")).resolve()
upload_dir.mkdir(parents=True, exist_ok=True)


def error(message, status):
    return jsonify({"error": message}), status


def valid_iso_date(value):
    if not isinstance(value, str):
        return False
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def valid_task(task):
    if not isinstance(task, dict):
        return False

    task_id = task.get("id")
    title = task.get("title")
    done = task.get("done")
    created_at = task.get("createdAt")

    if not isinstance(task_id, str) or not task_id.strip():
        return False
    if not isinstance(title, str) or not title.strip() or len(title) > 200:
        return False
    if not isinstance(done, bool):
        return False
    if (
        isinstance(created_at, bool)
        or not isinstance(created_at, (int, float))
        or (isinstance(created_at, float) and not isfinite(created_at))
        or created_at < 0
    ):
        return False

    completed_at = task.get("completedAt")
    if completed_at is not None and (
        isinstance(completed_at, bool)
        or not isinstance(completed_at, (int, float))
        or (isinstance(completed_at, float) and not isfinite(completed_at))
        or completed_at < 0
    ):
        return False

    priority = task.get("priority")
    if priority is not None and (not isinstance(priority, str) or priority not in {"high", "medium", "low"}):
        return False

    deadline = task.get("deadline")
    if deadline is not None and not valid_iso_date(deadline):
        return False

    return True


def valid_study_exams(exams, subjects):
    if not isinstance(exams, list):
        return False

    subject_ids = {
        subject.get("id")
        for subject in subjects
        if isinstance(subject, dict)
    }
    for exam in exams:
        if not isinstance(exam, dict):
            return False
        exam_id = exam.get("id")
        name = exam.get("name")
        subject_id = exam.get("subjectId")
        exam_date = exam.get("date")
        if not isinstance(exam_id, str) or not exam_id.strip():
            return False
        if not isinstance(name, str) or not name.strip() or len(name) > 200:
            return False
        if not isinstance(subject_id, str) or subject_id not in subject_ids:
            return False
        if not valid_iso_date(exam_date):
            return False

        description = exam.get("description")
        if description is not None and (
            not isinstance(description, str) or len(description) > 1000
        ):
            return False

    return True


def valid_study_sessions(sessions, subjects):
    if not isinstance(sessions, list):
        return False

    subject_topics = {
        subject.get("id"): {
            topic.get("id")
            for topic in subject.get("topics", [])
            if isinstance(topic, dict)
        }
        for subject in subjects
        if isinstance(subject, dict)
    }
    for session in sessions:
        if not isinstance(session, dict):
            return False
        session_id = session.get("id")
        subject_id = session.get("subjectId")
        if not isinstance(session_id, str) or not session_id.strip():
            return False
        if not isinstance(subject_id, str) or subject_id not in subject_topics:
            return False

        topic_id = session.get("topicId")
        if topic_id is not None and (
            not isinstance(topic_id, str)
            or not topic_id.strip()
            or topic_id not in subject_topics[subject_id]
        ):
            return False

        if not valid_iso_date(session.get("date")):
            return False
        start_time = session.get("startTime")
        end_time = session.get("endTime")
        if not isinstance(start_time, str) or re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", start_time) is None:
            return False
        if not isinstance(end_time, str) or re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", end_time) is None:
            return False
        if end_time <= start_time:
            return False

        notes = session.get("notes")
        if notes is not None and (not isinstance(notes, str) or len(notes) > 1000):
            return False

    return True


def valid_study_subjects(subjects):
    if not isinstance(subjects, list):
        return False

    for subject in subjects:
        if not isinstance(subject, dict):
            return False
        subject_id = subject.get("id")
        name = subject.get("name")
        topics = subject.get("topics")
        if not isinstance(subject_id, str) or not subject_id.strip():
            return False
        if not isinstance(name, str) or not name.strip() or len(name) > 100:
            return False
        if not isinstance(topics, list):
            return False

        for topic in topics:
            if not isinstance(topic, dict):
                return False
            topic_id = topic.get("id")
            title = topic.get("title")
            completed = topic.get("completed")
            if not isinstance(topic_id, str) or not topic_id.strip():
                return False
            if not isinstance(title, str) or not title.strip() or len(title) > 200:
                return False
            if not isinstance(completed, bool):
                return False

    return True


def valid_study_resource_document(document, subjects, workspace_type):
    if "studyResource" not in document:
        return True
    if workspace_type != "study" or not isinstance(subjects, list):
        return False

    resource = document["studyResource"]
    if not isinstance(resource, dict):
        return False
    title = resource.get("title")
    subject_id = resource.get("subjectId")
    if not isinstance(title, str) or not title.strip() or len(title) > 200:
        return False
    if not isinstance(subject_id, str) or not subject_id.strip():
        return False

    subject = next(
        (item for item in subjects if isinstance(item, dict) and item.get("id") == subject_id),
        None,
    )
    if subject is None:
        return False

    description = resource.get("description")
    if description is not None and (
        not isinstance(description, str) or len(description) > 1000
    ):
        return False

    if "topicId" in resource:
        topic_id = resource["topicId"]
        if not isinstance(topic_id, str) or not topic_id.strip():
            return False
        topics = subject.get("topics", [])
        if not any(isinstance(topic, dict) and topic.get("id") == topic_id for topic in topics):
            return False

    return True


def workspace_payload(data):
    if not isinstance(data, dict):
        return None
    required = ("name", "goal", "description", "type", "createdAt", "tasks", "milestones", "notes", "documents")
    if any(key not in data for key in required):
        return None

    if not all(isinstance(data[key], str) for key in ("name", "goal", "description")):
        return None
    if not data["name"].strip() or not data["goal"].strip():
        return None

    workspace_type = data["type"]
    if not isinstance(workspace_type, str) or workspace_type.strip().lower() not in {"study", "project", "personal"}:
        return None

    created_at = data["createdAt"]
    if (
        isinstance(created_at, bool)
        or not isinstance(created_at, (int, float))
        or (isinstance(created_at, float) and not isfinite(created_at))
        or created_at < 0
    ):
        return None

    if "studySubjects" in data and not valid_study_subjects(data["studySubjects"]):
        return None
    if any(not isinstance(data[key], list) for key in ("tasks", "milestones", "notes", "documents")):
        return None
    if not all(valid_task(task) for task in data["tasks"]):
        return None
    if any(not isinstance(item, dict) for key in ("milestones", "notes", "documents") for item in data[key]):
        return None
    subjects = data.get("studySubjects", [])
    if not all(valid_study_resource_document(item, subjects, workspace_type.strip().lower()) for item in data["documents"]):
        return None
    if "studyExams" in data and not valid_study_exams(data["studyExams"], data.get("studySubjects", [])):
        return None
    if "studySessions" in data and not valid_study_sessions(data["studySessions"], data.get("studySubjects", [])):
        return None

    if "deadline" in data and data["deadline"] is not None and not isinstance(data["deadline"], str):
        return None
    if "isSample" in data and not isinstance(data["isSample"], bool):
        return None
    if "id" in data and (not isinstance(data["id"], str) or not data["id"].strip()):
        return None

    payload = {key: value for key, value in data.items() if key != "_id"}
    payload["type"] = workspace_type.strip().lower()
    return payload


def workspace_or_404(workspace_id):
    workspace = workspaces.find_one({"id": workspace_id}, {"_id": 0})
    return workspace


@app.get("/api/health")
def health():
    try:
        mongo.admin.command("ping")
    except PyMongoError:
        return jsonify({"status": "degraded", "database": "unavailable"}), 503
    return jsonify({"status": "ok", "database": "connected"})


@app.get("/api/workspaces")
def list_workspaces():
    try:
        return jsonify(list(workspaces.find({}, {"_id": 0}).sort("createdAt", -1)))
    except PyMongoError:
        return error("Database unavailable.", 503)


@app.post("/api/workspaces/generate")
def generate_workspace():
    try:
        generation_request = WorkspaceGenerationRequest.model_validate(request.get_json(silent=True))
    except ValidationError:
        return error("A goal and type of study or project are required; description must be text.", 400)

    try:
        draft = generate_workspace_draft(generation_request)
    except WorkspaceAIConfigurationError:
        return error("AI workspace generation is not configured.", 503)
    except WorkspaceAIUnavailableError:
        return error("Gemini is temporarily unavailable. Please try again later.", 503)
    except WorkspaceAITimeoutError:
        app.logger.exception("AI workspace generation timed out.")
        return error("AI workspace generation timed out.", 504)
    except WorkspaceAIProviderError:
        app.logger.exception("AI workspace generation failed.")
        return error("Could not generate a workspace draft.", 502)
    except Exception:
        app.logger.exception("Unexpected error while generating workspace.")
        return error("Workspace generation failed due to an internal error.", 500)
    return jsonify(draft.model_dump(mode="json", by_alias=True, exclude_none=True))


@app.post("/api/workspaces")
def create_workspace():
    payload = workspace_payload(request.get_json(silent=True))
    if payload is None:
        return error("Workspace payload is invalid or missing required fields.", 400)
    payload.setdefault("id", str(uuid.uuid4()))
    try:
        workspaces.insert_one(payload.copy())
    except PyMongoError:
        return error("Could not save workspace.", 503)
    return jsonify(payload), 201


@app.put("/api/workspaces/<workspace_id>")
def update_workspace(workspace_id):
    payload = workspace_payload(request.get_json(silent=True))
    if payload is None:
        return error("Workspace payload is invalid or missing required fields.", 400)
    payload["id"] = workspace_id
    try:
        existing = workspaces.find_one({"id": workspace_id}, {"_id": 0, "documents": 1})
        if existing is None:
            return error("Workspace not found.", 404)
        stored_documents = {item.get("id"): item for item in existing.get("documents", [])}
        payload["documents"] = [
            {**stored_documents.get(item.get("id"), {}), **item}
            for item in payload["documents"]
        ]
        result = workspaces.replace_one({"id": workspace_id}, payload)
    except PyMongoError:
        return error("Could not update workspace.", 503)
    if result.matched_count == 0:
        return error("Workspace not found.", 404)
    return jsonify(payload)


@app.delete("/api/workspaces/<workspace_id>")
def delete_workspace(workspace_id):
    try:
        workspace = workspace_or_404(workspace_id)
        if workspace is None:
            return error("Workspace not found.", 404)
        result = workspaces.delete_one({"id": workspace_id})
    except PyMongoError:
        return error("Could not delete workspace.", 503)
    if result.deleted_count == 0:
        return error("Workspace not found.", 404)
    workspace_path = upload_dir / workspace_id
    if workspace_path.exists():
        for path in workspace_path.iterdir():
            if path.is_file():
                path.unlink()
        workspace_path.rmdir()
    return jsonify({"deleted": True})


@app.post("/api/workspaces/<workspace_id>/documents")
def upload_document(workspace_id):
    if workspace_or_404(workspace_id) is None:
        return error("Workspace not found.", 404)
    file = request.files.get("file")
    if file is None or not file.filename:
        return error("A file is required.", 400)
    document_id = str(uuid.uuid4())
    workspace_path = upload_dir / workspace_id
    workspace_path.mkdir(parents=True, exist_ok=True)
    filename = secure_filename(file.filename)
    stored_path = workspace_path / f"{document_id}-{filename}"
    file.save(stored_path)
    document = {
        "id": document_id,
        "name": file.filename,
        "size": stored_path.stat().st_size,
        "mime": file.mimetype or "application/octet-stream",
        "addedAt": int(__import__("time").time() * 1000),
        "storage": "uploaded",
        "path": str(stored_path),
    }
    try:
        workspaces.update_one({"id": workspace_id}, {"$push": {"documents": document}})
    except PyMongoError:
        stored_path.unlink(missing_ok=True)
        return error("Could not save document metadata.", 503)
    return jsonify({key: value for key, value in document.items() if key != "path"}), 201


@app.get("/api/workspaces/<workspace_id>/documents/<document_id>")
def download_document(workspace_id, document_id):
    workspace = workspace_or_404(workspace_id)
    if workspace is None:
        return error("Workspace not found.", 404)
    document = next((item for item in workspace.get("documents", []) if item.get("id") == document_id), None)
    if document is None or not document.get("path"):
        return error("Document not found.", 404)
    path = Path(document["path"])
    if not path.is_file():
        return error("Document file is missing.", 404)
    return send_file(
        path,
        download_name=document["name"],
        mimetype=document.get("mime"),
        as_attachment=request.args.get("download") == "1",
    )


@app.delete("/api/workspaces/<workspace_id>/documents/<document_id>")
def delete_document(workspace_id, document_id):
    workspace = workspace_or_404(workspace_id)
    if workspace is None:
        return error("Workspace not found.", 404)
    document = next((item for item in workspace.get("documents", []) if item.get("id") == document_id), None)
    if document is None:
        return error("Document not found.", 404)
    try:
        result = workspaces.update_one(
            {"id": workspace_id},
            {"$pull": {"documents": {"id": document_id}}},
        )
    except PyMongoError:
        return error("Could not delete document.", 503)
    if result.modified_count == 0:
        return error("Document not found.", 404)
    if document.get("path"):
        Path(document["path"]).unlink(missing_ok=True)
    return jsonify({"deleted": True})


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=os.getenv("FLASK_DEBUG") == "1")
