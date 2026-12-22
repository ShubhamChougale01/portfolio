from rest_framework import serializers


class ContactSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, error_messages={
        "max_length": "Name must be 100 characters or fewer.",
    })
    email = serializers.EmailField(max_length=254, error_messages={
        "invalid": "Please enter a valid email address.",
    })
    # The form always sends one, but an enquiry without it is still an enquiry.
    subject = serializers.CharField(
        max_length=200, required=False, allow_blank=True, allow_null=True, default="",
        error_messages={"max_length": "Subject must be 200 characters or fewer."},
    )
    message = serializers.CharField(max_length=5000, error_messages={
        "max_length": "Message must be 5000 characters or fewer.",
    })

    def validate_name(self, value):
        return " ".join(value.split())

    def validate_subject(self, value):
        # Collapse newlines: this ends up in an email header.
        return " ".join((value or "").split())
