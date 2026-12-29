# API guide

Interactive OpenAPI: `/docs`. All REST resources use `/api`; all except health and authentication require the HttpOnly cookie returned from login, register or demo. Cookies expire in eight hours. The API enforces row ownership; IDs from another workspace return 404. Errors use `{"error":{"code":422,"message":"Validation failed","details":[...]}}`. Unexpected failures omit exception details and are logged server-side.

| Resource | Methods | Purpose |
| --- | --- | --- |
| `/api/health` | GET | Database connectivity and model availability |
| `/api/auth/register`, `/api/auth/login`, `/api/auth/demo`, `/api/auth/logout` | POST | Session lifecycle |
| `/api/auth/me` | GET | User profile and preferences |
| `/api/settings` | PUT | Validated name, theme, notification, simulation and threshold settings |
| `/api/machines` | GET, POST | Registry |
| `/api/machines/{id}` | GET, PUT, DELETE | Details, edit, archive |
| `/api/predictions` | POST, GET | Assess and list history; optional machine_id filter |
| `/api/predictions/batch` | POST multipart CSV | Atomic validation before 1–500 assessments |
| `/api/anomalies` | GET | Optional machine_id, start, end filters |
| `/api/anomalies/detect` | POST | Assess operating point, persist anomalous condition |
| `/api/models` | GET | Genuine saved validation and test evaluation |
| `/api/explanations`, `/api/explanations/{prediction_id}` | GET | Global and individual approximate SHAP |
| `/api/datasets` | GET | UCI schema, preview, class/mode distributions, statistics |
| `/api/datasets/import`, `/api/datasets/export` | POST / GET | Quarantined CSV import / original export |
| `/api/maintenance` | GET, POST | Tasks and due reminders |
| `/api/maintenance/{id}` | PATCH | Update scheduled / in_progress / completed |
| `/api/notifications` | GET | Workspace notification history |
| `/api/notifications/{id}` | PATCH | Mark read |
| `/api/dashboard?days=30` | GET | Aggregated saved assessments and fleet |
| `/api/rul` | GET, POST | FD001 model metadata / inference |
| `/api/rul/example` | GET | Actual last snapshot of official test engine 1 |
| `/api/rul/history` | GET | Separate engine-RUL history |
| `/api/reports/{kind}?format=csv` | GET | health, predictions, maintenance, models, datasets; CSV or PDF |

WebSocket: `/api/ws/monitoring/{machine_id}?interval=2`. The same cookie and an allowed Origin are required. CNC classifier availability is checked before accept. Every payload includes `simulated:true`, six sensor inputs, timestamp and model assessment. Allowed interval: 1–30 seconds. Disconnect/stop ends production of readings. No query-string session secrets are used.

A classifier input requires a registered supported machine and exactly the following fields: machine_id (positive integer), quality L/M/H; air_temperature 280–330 K; process_temperature 290–360 K and at least air temperature; rotational_speed 500–3500 rpm; torque 0–100 Nm; tool_wear 0–300 min. All numbers must be finite. These are portfolio input guards, not industrial operating safety limits. Frontend Celsius values convert to Kelvin before submission. Batch files always use Kelvin.

RUL inputs use cycle plus 3 settings and 21 sensor values, in original FD001 column order. They are independent of the machine registry's CNC classifier and never create CNC RUL predictions.

CSV uploads: 2 MB maximum. All CSV records validate before batch predictions are persisted. Model artifacts are loaded only from trusted local generated files, never user-supplied uploads. Unavailable models return 503. Restart the API after retraining.
