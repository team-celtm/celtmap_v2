from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, ConfigDict, model_validator


class Model(BaseModel):
    model_config = ConfigDict(
        extra="ignore", str_strip_whitespace=True, allow_inf_nan=False
    )


class ClassCreate(Model):
    name: str = Field(min_length=1, max_length=160)
    code: str = Field(min_length=1, max_length=50)
    department: str = Field(default="", max_length=120)
    semester: str = Field(default="", max_length=80)
    year: int = Field(default=2026, ge=2000, le=2100)


class Invite(Model):
    email: str = Field(min_length=3, max_length=254)
    role: Literal["student", "teacher", "admin"] = "student"


class Member(Model):
    email: str = Field(min_length=3, max_length=254)


class Criterion(Model):
    criterion: str = Field(min_length=1, max_length=160)
    maxPts: float = Field(gt=0, le=1000)
    description: str = Field(default="", max_length=2000)
    skillId: UUID | None = None


class AssignmentCreate(Model):
    classId: UUID
    title: str = Field(min_length=1, max_length=200)
    instructions: str = Field(min_length=1, max_length=20000)
    modelAnswer: str = Field(default="", max_length=50000)
    isAssessment: bool = False
    requiresSeb: bool = False
    dueDate: datetime | None = None
    latePolicy: Literal["accept", "reject"] = "accept"
    submissionFormat: Literal["link", "text", "file", "notebook"] = "text"
    maxScore: float = Field(gt=0, le=1000)
    status: Literal["draft", "published"] = "published"
    resubmissionAllowed: bool = True
    rubric: list[Criterion] = Field(min_length=1, max_length=30)
    relevantSkills: list[str] = Field(default_factory=list, max_length=30)
    fileIds: list[UUID] = Field(default_factory=list, max_length=10)
    customQuestions: list[dict] = Field(default_factory=list)
    questionIds: list[UUID] = Field(default_factory=list)

    @model_validator(mode="after")
    def rubric_total(self):
        if abs(sum(r.maxPts for r in self.rubric) - self.maxScore) > 0.001:
            raise ValueError("Rubric maximums must equal maximum score.")
        if len({r.criterion for r in self.rubric}) != len(self.rubric):
            raise ValueError("Criterion names must be unique.")
        if self.dueDate and self.dueDate.tzinfo is None:
            raise ValueError("Deadline must include a timezone.")
        return self


class SubmissionCreate(Model):
    submissionType: Literal["link", "text", "file", "notebook"]
    submissionContent: str = Field(default="", max_length=100000)
    submissionUrl: str | None = Field(default=None, max_length=2048)
    fileId: UUID | None = None
    requestId: UUID


class EvaluationCreate(Model):
    criterionScores: dict[str, float]
    feedback: str = Field(default="", max_length=20000)
    returnForRevision: bool = False


class MaterialCreate(Model):
    title: str = Field(min_length=1, max_length=200)
    sharedClassIds: list[UUID] = Field(min_length=1, max_length=20)
    targetSkill: str = Field(min_length=1, max_length=160)
    format: Literal["pdf", "notebook", "link", "slides", "video"] = "link"
    topic: str = Field(default="", max_length=200)
    level: Literal["Beginner", "Intermediate", "Advanced"] = "Beginner"
    estimatedEffort: str = Field(default="", max_length=100)
    url: str | None = Field(default=None, max_length=2048)
    fileId: UUID | None = None


class RecommendationDecision(Model):
    status: Literal["approved", "dismissed"]
    materialId: UUID | None = None
