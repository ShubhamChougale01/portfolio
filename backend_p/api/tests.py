import json
from unittest import mock

import httpx
from django.core import mail
from django.core.cache import cache
from django.db import DatabaseError
from django.test import SimpleTestCase, TestCase, override_settings

from . import views
from .models import ContactSubmission


class HealthTests(SimpleTestCase):
    # SimpleTestCase forbids queries, so this also proves it needs no database.
    def test_ok(self):
        self.assertEqual(self.client.get("/healthz").json(), {"status": "ok"})


class CannedAnswerTests(SimpleTestCase):
    def assertAnswers(self, expected, questions):
        for question in questions:
            with self.subTest(question=question):
                self.assertEqual(views._canned_answer(question), expected)

    def test_greetings(self):
        self.assertAnswers(views.GREETING_ANSWER, ["hi", "Hello!", "hey there", "Good morning"])

    def test_availability(self):
        self.assertAnswers(views.AVAILABILITY_ANSWER, [
            "Is he available for work?", "Is Shubham open to opportunities?",
            "Does he do freelance work?", "Can I hire him?", "Is he looking for a job?",
        ])

    def test_contact_details(self):
        self.assertAnswers(views.CONTACT_ANSWER, [
            "What is his email?", "email", "What's his phone number?", "his mobile number",
            "How do I contact him?", "How can I get in touch?", "Is he on LinkedIn?",
        ])

    def test_broken_form(self):
        self.assertAnswers(views.CONTACT_FALLBACK_ANSWER, [
            "the contact form is not working", "The contact form isn\u2019t working",
            "contact form is broken", "I can't submit the form", "my message won't send",
            "his email is not working",
        ])

    def test_portfolio_questions_are_not_intercepted(self):
        self.assertAnswers(None, [
            "What CV projects has he built?", "Has he built mobile apps?",
            "Did he build a phone app?", "Which projects automate email?",
            "Tell me about the email automation", "How does he handle errors in his agents?",
            "Where does he work?", "Where did he study?", "Hi, what projects has he built?",
            "What does the call routing project do?",
        ])


class RetrievalTests(SimpleTestCase):
    def test_resume_sections_are_found(self):
        self.assertEqual(set(views.resume_sections), set(views.RESUME_HEADINGS))

    def test_resume_questions_reach_the_right_facts(self):
        cases = {
            "Where does he work?": "Coditas",
            "Who is his current employer?": "Coditas",
            "Where did he study?": "MIT-ADT University",
            "What degree does he have?": "Master of Computer Applications",
            "What certifications does he have?": "SnowPro Core",
            "What is his tech stack?": "LangGraph",
            "What CV projects has he built?": "YOLOv8",
        }
        for question, fact in cases.items():
            with self.subTest(question=question):
                self.assertIn(fact, "\n".join(views.retrieve(question)))

    def test_contact_details_never_reach_the_model(self):
        corpus = "\n".join([*views.corpus_chunks, *views.resume_sections.values()])
        self.assertNotRegex(corpus, views.EMAIL_RE)
        self.assertNotRegex(corpus, views.PHONE_RE)

    def test_off_topic_retrieves_nothing(self):
        self.assertEqual(views.retrieve("What is the capital of France?"), [])

    HISTORY = [
        {"role": "user", "content": "Tell me about the pneumonia project"},
        {"role": "assistant", "content": "He built CNN models to detect pneumonia from chest X-rays."},
    ]

    def test_follow_up_continues_the_topic(self):
        self.assertEqual(views.retrieve("tell me more"), [])
        for question in ("tell me more", "what tech did that use?", "why?"):
            with self.subTest(question=question):
                self.assertIn("Pneumonia", views.retrieve(question, self.HISTORY)[0])

    def test_follow_up_uses_the_latest_topic(self):
        history = self.HISTORY + [
            {"role": "user", "content": "What is the BigQuery MCP Server?"},
            {"role": "assistant", "content": "It gives AI agents safe access to BigQuery datasets."},
        ]
        self.assertIn("BigQuery", views.retrieve("tell me more", history)[0])

    def test_naming_a_new_topic_beats_history(self):
        top = views.retrieve("tell me more about the turf booking platform", self.HISTORY)[0]
        self.assertIn("Turf", top)


@mock.patch.object(views, "GROQ_API_KEY", "test")
class RagEndpointTests(SimpleTestCase):
    def setUp(self):
        cache.clear()

    def ask(self, body, **extra):
        return self.client.post("/rag", json.dumps(body), content_type="application/json", **extra)

    def test_get_is_405(self):
        browser_accept = "text/html,application/xhtml+xml,*/*;q=0.8"
        self.assertEqual(self.client.get("/rag", HTTP_ACCEPT=browser_accept).status_code, 405)

    def test_list_body_is_400(self):
        self.assertEqual(self.ask([1, 2]).status_code, 400)

    def test_rate_limit_ignores_spoofed_forwarded_header(self):
        codes = [
            self.ask({"question": "hi"}, HTTP_X_FORWARDED_FOR=f"10.0.0.{i}").status_code
            for i in range(16)
        ]
        self.assertEqual(codes, [200] * 15 + [429])

    @override_settings(BEHIND_CLOUDFLARE=True)
    def test_rate_limit_is_per_visitor(self):
        for _ in range(16):
            last = self.ask({"question": "hi"}, HTTP_CF_CONNECTING_IP="203.0.113.1")
        self.assertEqual(last.status_code, 429)
        other = self.ask({"question": "hi"}, HTTP_CF_CONNECTING_IP="203.0.113.2")
        self.assertEqual(other.status_code, 200)


@override_settings(EMAIL_IS_CONFIGURED=True)
class ContactEndpointTests(TestCase):
    VALID = {"name": "Ada", "email": "ada@example.com", "subject": "AI Agent inquiry", "message": "Hello"}

    def setUp(self):
        cache.clear()

    def send(self, body):
        return self.client.post("/api/contact/", json.dumps(body), content_type="application/json")

    def test_stored_and_emailed(self):
        response = self.send(self.VALID)
        self.assertEqual(response.json(), {"status": "success", "notified": True})
        self.assertEqual(ContactSubmission.objects.get().email, "ada@example.com")
        self.assertEqual(mail.outbox[0].reply_to, ["ada@example.com"])

    @override_settings(EMAIL_IS_CONFIGURED=False)
    def test_unsent_email_is_reported(self):
        self.assertEqual(self.send(self.VALID).json(), {"status": "success", "notified": False})
        self.assertEqual(ContactSubmission.objects.count(), 1)

    def test_subject_is_optional(self):
        body = {k: v for k, v in self.VALID.items() if k != "subject"}
        self.assertEqual(self.send(body).status_code, 200)

    def test_newlines_cannot_reach_the_email_headers(self):
        self.assertTrue(self.send({**self.VALID, "subject": "a\nBcc: x@example.com"}).json()["notified"])
        self.assertNotIn("\n", mail.outbox[0].subject)

    def test_bad_input_gets_a_clear_error(self):
        cases = [
            ({**self.VALID, "email": "nope"}, "Please enter a valid email address."),
            ({**self.VALID, "message": ""}, "Name, email and message are required."),
            ({"name": "Ada"}, "Name, email and message are required."),
            ({**self.VALID, "name": "x" * 101}, "Name must be 100 characters or fewer."),
        ]
        for body, error in cases:
            with self.subTest(error=error):
                response = self.send(body)
                self.assertEqual((response.status_code, response.json()["error"]), (400, error))
        self.assertEqual(ContactSubmission.objects.count(), 0)

    def test_overlong_and_non_object_bodies(self):
        self.assertEqual(self.send({**self.VALID, "message": "x" * 5001}).status_code, 400)
        self.assertEqual(self.send([1]).status_code, 400)

    def test_database_failure_still_emails(self):
        with mock.patch.object(ContactSubmission.objects, "create", side_effect=DatabaseError):
            self.assertEqual(self.send(self.VALID).json()["notified"], True)
            with override_settings(EMAIL_IS_CONFIGURED=False):
                self.assertEqual(self.send(self.VALID).status_code, 503)

    def test_rate_limit(self):
        codes = [self.send(self.VALID).status_code for _ in range(6)]
        self.assertEqual(codes, [200] * 5 + [429])


@override_settings(
    EMAIL_IS_CONFIGURED=True,
    RESEND_API_KEY="re_test",
    DEFAULT_FROM_EMAIL="onboarding@resend.dev",
    CONTACT_NOTIFY_EMAIL="owner@example.com",
    EMAIL_BACKEND="api.email_backends.ResendEmailBackend",
)
class ResendTests(TestCase):
    def setUp(self):
        cache.clear()

    def send(self, **reply):
        # The test runner swaps EMAIL_BACKEND for its own; the override above
        # puts the real one back, with only the network call faked.
        with mock.patch("api.email_backends.httpx.post", **reply) as post:
            response = self.client.post(
                "/api/contact/", json.dumps(ContactEndpointTests.VALID), content_type="application/json"
            )
        return response.json(), post

    def test_enquiry_is_posted_to_resend(self):
        result, post = self.send(return_value=httpx.Response(200, json={"id": "1"}))
        self.assertTrue(result["notified"])
        payload = post.call_args.kwargs["json"]
        self.assertEqual(payload["from"], '"Ada (portfolio)" <onboarding@resend.dev>')
        self.assertEqual(payload["to"], ["owner@example.com"])
        self.assertEqual(payload["reply_to"], ["ada@example.com"])
        self.assertIn("Hello", payload["text"])
        self.assertIn("User-Agent", post.call_args.kwargs["headers"])

    def test_rejection_and_outage_are_reported_as_unsent(self):
        for reply in (
            {"return_value": httpx.Response(403, json={"message": "testing emails only"})},
            {"side_effect": httpx.ConnectTimeout("timed out")},
        ):
            with self.subTest(reply=reply):
                self.assertFalse(self.send(**reply)[0]["notified"])
        self.assertEqual(ContactSubmission.objects.count(), 2)
