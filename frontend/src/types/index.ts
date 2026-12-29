export interface Machine {
  id: number;
  name: string;
  machine_type: string;
  location: string;
  status: string;
  model_available: boolean;
  created_at: string;
}
export interface User {
  id: number;
  name: string;
  email: string;
  preferences: {
    theme?: "dark" | "light";
    notifications?: boolean;
    simulation_interval?: number;
    alert_threshold?: number;
    anomaly_threshold?: number;
  };
}
export interface Prediction {
  id: number;
  machine_id: number;
  inputs: Record<string, unknown>;
  result: {
    condition: string;
    failure_probability: number;
    model_version: string;
    timestamp: string;
    actions: string[];
    failure_modes: { mode: string; score: number; detected: boolean }[];
  };
  created_at: string;
}
