from typing import Literal
from datetime import date
from pydantic import BaseModel, Field, ConfigDict, model_validator


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Credentials(Strict):
    email: str = Field(
        min_length=5, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
    )
    password: str = Field(min_length=8, max_length=128)


class Register(Credentials):
    name: str = Field(min_length=1, max_length=100)


class MachineInput(Strict):
    name: str = Field(min_length=1, max_length=100)
    machine_type: Literal[
        "cnc", "motor", "pump", "compressor", "conveyor", "aircraft_engine"
    ] = "cnc"
    location: str = Field(default="", max_length=100)


class Sensors(Strict):
    quality: Literal["L", "M", "H"] = "M"
    air_temperature: float = Field(ge=280, le=330)
    process_temperature: float = Field(ge=290, le=360)
    rotational_speed: float = Field(ge=500, le=3500)
    torque: float = Field(ge=0, le=100)
    tool_wear: float = Field(ge=0, le=300)

    @model_validator(mode="after")
    def temperature_order(self):
        if self.process_temperature < self.air_temperature:
            raise ValueError("Process temperature must be at least air temperature")
        return self


class PredictInput(Sensors):
    machine_id: int = Field(gt=0)


class TaskInput(Strict):
    machine_id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=200)
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    status: Literal["scheduled", "in_progress", "completed"] = "scheduled"
    due_date: date
    notes: str = Field(default="", max_length=2000)


class TaskUpdate(Strict):
    status: Literal["scheduled", "in_progress", "completed"]


class Preferences(Strict):
    name: str = Field(min_length=1, max_length=100)
    theme: Literal["dark", "light"] = "dark"
    notifications: bool = True
    simulation_interval: float = Field(ge=1, le=30, default=2)
    alert_threshold: float = Field(ge=0.05, le=0.99, default=0.5)
    anomaly_threshold: float = Field(ge=-0.5, le=0.5, default=0)


class RULInput(Strict):
    cycle: int = Field(ge=1, le=10000)
    settings: list[float] = Field(min_length=3, max_length=3)
    sensors: list[float] = Field(min_length=21, max_length=21)
