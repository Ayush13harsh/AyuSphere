import re
from typing import Annotated
from uuid import UUID
from pydantic import AfterValidator, BaseModel, EmailStr, Field, StringConstraints, field_validator


def validate_password(password):
    if not all(re.search(pattern, password) for pattern in (r"[A-Z]", r"[a-z]", r"[0-9]")):
        raise ValueError("Use an uppercase letter, a lowercase letter and a number")
    return password


# Addresses are compared case-insensitively, so "Ayu@Mail.com" and "ayu@mail.com" are one account.
Email = Annotated[EmailStr, AfterValidator(lambda value: value.strip().lower())]
Code = Annotated[str, Field(pattern=r"^[0-9]{6}$")]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Password = Annotated[str, Field(min_length=8, max_length=256)]


class UserCreate(BaseModel):
    email: Email
    password: Password

    @field_validator("password")
    @classmethod
    def password_strength(cls, value):
        return validate_password(value)


class VerifySignupRequest(UserCreate):
    otp: Code


class ForgotPasswordRequest(BaseModel):
    email: Email


class ResetPasswordRequest(ForgotPasswordRequest):
    otp: Code
    new_password: Password

    @field_validator("new_password")
    @classmethod
    def password_strength(cls, value):
        return validate_password(value)


class UserResponse(BaseModel):
    id: str = Field(alias="_id")
    email: str


class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str


def contact_number(value):
    # The original app saved Indian contacts as ten local digits.
    if re.fullmatch(r"[0-9]{10}", value):
        return "+91" + value
    if re.fullmatch(r"\+[1-9][0-9]{7,14}", value):
        return value
    raise ValueError("Use ten digits for India or an international number with a country code")


class ContactCreate(BaseModel):
    name: Name
    phone: str = Field(min_length=8, max_length=24)
    relationship: str = Field(default="other", max_length=80)

    @field_validator("phone")
    @classmethod
    def phone_number(cls, value):
        return contact_number(value.strip())


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    blood_type: str | None = Field(default=None, max_length=30)
    allergies: str | None = Field(default=None, max_length=2000)
    medications: str | None = Field(default=None, max_length=2000)
    medical_conditions: str | None = Field(default=None, max_length=2000)


class SOSRequest(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    request_id: UUID | None = None
