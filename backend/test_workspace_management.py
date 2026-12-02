import unittest
from unittest.mock import patch

from app import app, workspace_payload


def valid_workspace(**overrides):
    workspace = {
        "id": "workspace-1",
        "name": "Exam preparation",
        "goal": "Prepare for the final exams",
        "description": "",
        "type": "study",
        "createdAt": 1760000000000,
        "tasks": [{"id": "task-1", "title": "Review notes", "done": False, "createdAt": 1760000000000}],
        "milestones": [],
        "notes": [],
        "documents": [],
    }
    workspace.update(overrides)
    return workspace


def valid_study_exam(**overrides):
    exam = {
        "id": "exam-1",
        "name": "Algorithms final",
        "subjectId": "subject-1",
        "date": "2026-12-10",
        "description": "Review sorting and graph algorithms.",
    }
    exam.update(overrides)
    return exam


def valid_study_subjects():
    return [{"id": "subject-1", "name": "Algorithms", "topics": []}]


def valid_study_session(**overrides):
    session = {
        "id": "session-1",
        "subjectId": "subject-1",
        "topicId": "topic-1",
        "date": "2026-12-10",
        "startTime": "09:30",
        "endTime": "10:45",
        "notes": "Review sorting algorithms.",
    }
    session.update(overrides)
    return session


def valid_study_resource(**overrides):
    resource = {
        "title": "Lecture slides",
        "description": "Week one materials.",
        "subjectId": "subject-1",
        "topicId": "topic-1",
    }
    resource.update(overrides)
    return resource


def valid_document(**overrides):
    document = {
        "id": "document-1",
        "name": "lecture.pdf",
        "size": 1024,
        "mime": "application/pdf",
        "addedAt": 1760000000000,
        "storage": "uploaded",
    }
    document.update(overrides)
    return document


def study_subjects_with_topic():
    return [{
        "id": "subject-1",
        "name": "Algorithms",
        "topics": [{"id": "topic-1", "title": "Sorting", "completed": False}],
    }]


class WorkspacePayloadTests(unittest.TestCase):
    def test_accepts_existing_personal_workspace_and_preserves_extra_fields(self):
        payload = workspace_payload(valid_workspace(type="personal", legacyField={"kept": True}, _id="mongo-id"))

        self.assertEqual(payload["type"], "personal")
        self.assertEqual(payload["legacyField"], {"kept": True})
        self.assertNotIn("_id", payload)

    def test_normalizes_workspace_type_without_rejecting_study(self):
        payload = workspace_payload(valid_workspace(type=" Study "))

        self.assertEqual(payload["type"], "study")

    def test_rejects_invalid_workspace_type_and_collection_shapes(self):
        self.assertIsNone(workspace_payload(valid_workspace(type="unknown")))
        self.assertIsNone(workspace_payload(valid_workspace(tasks={"not": "a list"})))
        self.assertIsNone(workspace_payload(valid_workspace(tasks=["not an object"])))

    def test_accepts_legacy_tasks_without_deadline_or_priority(self):
        payload = workspace_payload(valid_workspace())

        self.assertIsNotNone(payload)
        self.assertNotIn("deadline", payload["tasks"][0])
        self.assertNotIn("priority", payload["tasks"][0])

    def test_accepts_legacy_workspace_without_study_subjects_and_valid_subjects(self):
        legacy_payload = workspace_payload(valid_workspace())
        subjects = [{
            "id": "subject-1",
            "name": "Algorithms",
            "topics": [{"id": "topic-1", "title": "Sorting", "completed": False}],
        }]
        payload = workspace_payload(valid_workspace(studySubjects=subjects))
        empty_subjects_payload = workspace_payload(valid_workspace(studySubjects=[]))
        subject_without_topics_payload = workspace_payload(valid_workspace(studySubjects=[{
            "id": "subject-2",
            "name": "Discrete Mathematics",
            "topics": [],
        }]))

        self.assertNotIn("studySubjects", legacy_payload)
        self.assertEqual(payload["studySubjects"], subjects)
        self.assertEqual(empty_subjects_payload["studySubjects"], [])
        self.assertEqual(subject_without_topics_payload["studySubjects"][0]["topics"], [])

    def test_rejects_invalid_study_subjects_and_topics(self):
        valid_subject = {
            "id": "subject-1",
            "name": "Algorithms",
            "topics": [{"id": "topic-1", "title": "Sorting", "completed": False}],
        }
        invalid_subjects = (
            None,
            {},
            ["not an object"],
            [{**valid_subject, "name": "  "}],
            [{**valid_subject, "name": "x" * 101}],
            [{**valid_subject, "topics": [{"id": "topic-1", "title": "Sorting", "completed": "false"}]}],
            [{**valid_subject, "topics": [{"id": "", "title": "Sorting", "completed": False}]}],
        )

        for subjects in invalid_subjects:
            with self.subTest(subjects=subjects):
                self.assertIsNone(workspace_payload(valid_workspace(studySubjects=subjects)))

    def test_accepts_legacy_workspace_without_exams_and_valid_study_exams(self):
        legacy_payload = workspace_payload(valid_workspace())
        exam = valid_study_exam()
        payload = workspace_payload(valid_workspace(studySubjects=valid_study_subjects(), studyExams=[exam]))
        empty_payload = workspace_payload(valid_workspace(studyExams=[]))

        self.assertNotIn("studyExams", legacy_payload)
        self.assertEqual(payload["studyExams"], [exam])
        self.assertEqual(empty_payload["studyExams"], [])

    def test_rejects_invalid_study_exams(self):
        invalid_exams = (
            None,
            {},
            ["not an object"],
            [valid_study_exam(id=" ")],
            [valid_study_exam(name="  ")],
            [valid_study_exam(name="x" * 201)],
            [valid_study_exam(subjectId="missing-subject")],
            [valid_study_exam(date="2026-02-30")],
            [valid_study_exam(date="2026/12/10")],
            [valid_study_exam(description=12)],
            [valid_study_exam(description="x" * 1001)],
        )

        for exams in invalid_exams:
            with self.subTest(exams=exams):
                self.assertIsNone(workspace_payload(valid_workspace(
                    studySubjects=valid_study_subjects(),
                    studyExams=exams,
                )))

        self.assertIsNone(workspace_payload(valid_workspace(studyExams=[valid_study_exam()])))

    def test_accepts_legacy_workspace_without_sessions_and_valid_study_sessions(self):
        legacy_payload = workspace_payload(valid_workspace())
        session = valid_study_session()
        payload = workspace_payload(valid_workspace(
            studySubjects=study_subjects_with_topic(),
            studySessions=[session],
        ))
        empty_payload = workspace_payload(valid_workspace(studySessions=[]))
        optional_topic_payload = workspace_payload(valid_workspace(
            studySubjects=valid_study_subjects(),
            studySessions=[valid_study_session(topicId=None)],
        ))

        self.assertNotIn("studySessions", legacy_payload)
        self.assertEqual(payload["studySessions"], [session])
        self.assertEqual(empty_payload["studySessions"], [])
        self.assertIsNone(optional_topic_payload["studySessions"][0].get("topicId"))

    def test_accepts_study_resource_metadata_and_legacy_documents(self):
        document = valid_document(studyResource=valid_study_resource())
        payload = workspace_payload(valid_workspace(
            studySubjects=study_subjects_with_topic(),
            documents=[document],
        ))
        legacy_payload = workspace_payload(valid_workspace(documents=[valid_document()]))

        self.assertEqual(payload["documents"], [document])
        self.assertNotIn("studyResource", legacy_payload["documents"][0])

    def test_rejects_invalid_study_resource_metadata(self):
        invalid_resources = (
            valid_study_resource(title=" "),
            valid_study_resource(title="x" * 201),
            valid_study_resource(description=12),
            valid_study_resource(description="x" * 1001),
            valid_study_resource(subjectId="missing-subject"),
            valid_study_resource(topicId="missing-topic"),
            valid_study_resource(topicId=None),
        )

        for resource in invalid_resources:
            with self.subTest(resource=resource):
                self.assertIsNone(workspace_payload(valid_workspace(
                    studySubjects=study_subjects_with_topic(),
                    documents=[valid_document(studyResource=resource)],
                )))

        subjects_with_other_topic = study_subjects_with_topic() + [{
            "id": "subject-2",
            "name": "Discrete Mathematics",
            "topics": [{"id": "topic-2", "title": "Graphs", "completed": False}],
        }]
        self.assertIsNone(workspace_payload(valid_workspace(
            studySubjects=subjects_with_other_topic,
            documents=[valid_document(studyResource=valid_study_resource(topicId="topic-2"))],
        )))

    def test_accepts_existing_project_and_personal_documents(self):
        documents = [valid_document()]
        for workspace_type in ("project", "personal"):
            with self.subTest(workspace_type=workspace_type):
                payload = workspace_payload(valid_workspace(type=workspace_type, documents=documents))
                self.assertEqual(payload["documents"], documents)

    def test_rejects_study_resource_metadata_in_non_study_workspace(self):
        self.assertIsNone(workspace_payload(valid_workspace(
            type="project",
            studySubjects=study_subjects_with_topic(),
            documents=[valid_document(studyResource=valid_study_resource())],
        )))

    def test_rejects_invalid_study_sessions(self):
        invalid_sessions = (
            None,
            {},
            ["not an object"],
            [valid_study_session(id=" ")],
            [valid_study_session(subjectId="missing-subject")],
            [valid_study_session(topicId="missing-topic")],
            [valid_study_session(topicId=12)],
            [valid_study_session(date="2026-02-30")],
            [valid_study_session(date="2026/12/10")],
            [valid_study_session(startTime="9:30")],
            [valid_study_session(startTime="24:00")],
            [valid_study_session(endTime="10:60")],
            [valid_study_session(endTime="09:30")],
            [valid_study_session(endTime="09:29")],
            [valid_study_session(notes=12)],
            [valid_study_session(notes="x" * 1001)],
        )

        for sessions in invalid_sessions:
            with self.subTest(sessions=sessions):
                self.assertIsNone(workspace_payload(valid_workspace(
                    studySubjects=study_subjects_with_topic(),
                    studySessions=sessions,
                )))

        subjects_with_other_topic = study_subjects_with_topic() + [{
            "id": "subject-2",
            "name": "Discrete Mathematics",
            "topics": [{"id": "topic-2", "title": "Graphs", "completed": False}],
        }]
        self.assertIsNone(workspace_payload(valid_workspace(
            studySubjects=subjects_with_other_topic,
            studySessions=[valid_study_session(subjectId="subject-2")],
        )))
        self.assertIsNone(workspace_payload(valid_workspace(studySessions=[valid_study_session()])))

    def test_accepts_tasks_with_valid_deadline_priority_and_completion_time(self):
        task = {
            "id": "task-1",
            "title": "Review notes",
            "done": True,
            "createdAt": 1760000000000,
            "completedAt": 1760000100000,
            "deadline": "2026-12-10",
            "priority": "high",
        }

        self.assertIsNotNone(workspace_payload(valid_workspace(tasks=[task])))

    def test_rejects_invalid_task_titles_status_priority_deadline_and_timestamps(self):
        valid_task = valid_workspace()["tasks"][0]
        invalid_tasks = (
            {**valid_task, "title": "   "},
            {**valid_task, "title": "x" * 201},
            {**valid_task, "done": "false"},
            {**valid_task, "priority": "urgent"},
            {**valid_task, "deadline": "2026-02-30"},
            {**valid_task, "deadline": 1760000000000},
            {**valid_task, "createdAt": True},
            {**valid_task, "completedAt": float("nan")},
        )

        for task in invalid_tasks:
            with self.subTest(task=task):
                self.assertIsNone(workspace_payload(valid_workspace(tasks=[task])))

    def test_create_rejects_invalid_task_without_writing(self):
        invalid_task = {
            "id": "task-1",
            "title": "Review notes",
            "done": False,
            "createdAt": 1760000000000,
            "priority": "urgent",
        }
        with patch("app.workspaces.insert_one") as insert_one:
            response = app.test_client().post("/api/workspaces", json=valid_workspace(tasks=[invalid_task]))

        self.assertEqual(response.status_code, 400)
        insert_one.assert_not_called()

    def test_rejects_invalid_required_values_and_timestamps(self):
        self.assertIsNone(workspace_payload(valid_workspace(name="  ")))
        self.assertIsNone(workspace_payload(valid_workspace(goal=None)))
        self.assertIsNone(workspace_payload(valid_workspace(createdAt=float("nan"))))
        self.assertIsNone(workspace_payload(valid_workspace(createdAt=True)))


class WorkspaceRouteTests(unittest.TestCase):
    def test_create_rejects_invalid_payload_without_writing(self):
        with patch("app.workspaces.insert_one") as insert_one:
            response = app.test_client().post("/api/workspaces", json={"name": "Missing fields"})

        self.assertEqual(response.status_code, 400)
        self.assertIn("error", response.get_json())
        insert_one.assert_not_called()

    def test_create_accepts_a_valid_personal_workspace(self):
        with patch("app.workspaces.insert_one") as insert_one:
            insert_one.side_effect = lambda document: document.update({"_id": object()})
            response = app.test_client().post("/api/workspaces", json=valid_workspace(type="personal"))

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.get_json()["type"], "personal")
        self.assertTrue(response.get_json()["id"])
        insert_one.assert_called_once()

    def test_update_persists_task_deadline_and_priority(self):
        task = {
            "id": "task-1",
            "title": "Review notes",
            "done": False,
            "createdAt": 1760000000000,
            "deadline": "2026-12-10",
            "priority": "low",
        }
        with patch("app.workspaces.find_one", return_value={"documents": []}), patch("app.workspaces.replace_one") as replace_one:
            replace_one.return_value.matched_count = 1
            response = app.test_client().put("/api/workspaces/workspace-1", json=valid_workspace(tasks=[task]))

        self.assertEqual(response.status_code, 200)
        saved_task = replace_one.call_args.args[1]["tasks"][0]
        self.assertEqual(saved_task["deadline"], "2026-12-10")
        self.assertEqual(saved_task["priority"], "low")

    def test_update_persists_study_subjects_and_topics(self):
        subjects = [{
            "id": "subject-1",
            "name": "Algorithms",
            "topics": [{"id": "topic-1", "title": "Sorting", "completed": True}],
        }]
        with patch("app.workspaces.find_one", return_value={"documents": []}), patch("app.workspaces.replace_one") as replace_one:
            replace_one.return_value.matched_count = 1
            response = app.test_client().put(
                "/api/workspaces/workspace-1",
                json=valid_workspace(studySubjects=subjects),
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(replace_one.call_args.args[1]["studySubjects"], subjects)

    def test_update_persists_study_exams(self):
        exam = valid_study_exam()
        with patch("app.workspaces.find_one", return_value={"documents": []}), patch("app.workspaces.replace_one") as replace_one:
            replace_one.return_value.matched_count = 1
            response = app.test_client().put(
                "/api/workspaces/workspace-1",
                json=valid_workspace(studySubjects=valid_study_subjects(), studyExams=[exam]),
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(replace_one.call_args.args[1]["studyExams"], [exam])

    def test_update_persists_study_sessions(self):
        sessions = [valid_study_session()]
        with patch("app.workspaces.find_one", return_value={"documents": []}), patch("app.workspaces.replace_one") as replace_one:
            replace_one.return_value.matched_count = 1
            response = app.test_client().put(
                "/api/workspaces/workspace-1",
                json=valid_workspace(
                    studySubjects=study_subjects_with_topic(),
                    studySessions=sessions,
                ),
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(replace_one.call_args.args[1]["studySessions"], sessions)

    def test_update_preserves_document_storage_path_and_study_resource_metadata(self):
        document = valid_document(studyResource=valid_study_resource())
        stored_document = {**document, "path": "/uploads/workspace-1/document-1-lecture.pdf"}
        with patch("app.workspaces.find_one", return_value={"documents": [stored_document]}), patch("app.workspaces.replace_one") as replace_one:
            replace_one.return_value.matched_count = 1
            response = app.test_client().put(
                "/api/workspaces/workspace-1",
                json=valid_workspace(
                    studySubjects=study_subjects_with_topic(),
                    documents=[document],
                ),
            )

        self.assertEqual(response.status_code, 200)
        saved_document = replace_one.call_args.args[1]["documents"][0]
        self.assertEqual(saved_document["path"], stored_document["path"])
        self.assertEqual(saved_document["studyResource"], document["studyResource"])


if __name__ == "__main__":
    unittest.main()
