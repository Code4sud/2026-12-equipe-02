from typing import Literal

from pydantic import BaseModel, Field, SecretStr


class Login(BaseModel):
    login: str = Field(min_length=1, max_length=64)
    password: SecretStr = Field(min_length=12, max_length=128)


class Account(Login):
    role: Literal["admin", "central", "magasin"]
    store: str | None = None


class Request(BaseModel):
    store: str = Field(min_length=1, max_length=100)
    part: str = Field(min_length=1, max_length=120)
    qty: int = Field(ge=1, le=100000)
    vehicle: str = Field(default="", max_length=100)


class Approval(Request):
    revision: str


class Question(Request):
    question: str = Field(min_length=2, max_length=500)


class Purchase(BaseModel):
    request: Approval
    supplier: str
    part: str


class Decision(BaseModel):
    state: Literal["Validée", "Refusée", "Annulée"]


class TransferRequest(BaseModel):
    request: Approval
    donor: str = Field(min_length=1, max_length=100)
    part: str = Field(min_length=1, max_length=120)


class TransferAction(BaseModel):
    exceptional: bool = False
    action: Literal[
        "accepted", "preparing", "shipped", "received", "rejected", "cancelled"
    ]
    reason: str = Field(default="", max_length=500)
    phone: str = Field(default="", max_length=32)
    email: str = Field(default="", max_length=254)
    quantities: dict[str, int] | None = None
