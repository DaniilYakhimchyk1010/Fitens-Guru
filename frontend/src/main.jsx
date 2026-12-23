import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { UiProvider } from "./components/ui";
import "./styles.css";
import "./theme-accmate.css";
import "./styles/ui.css";
import "./styles/shell.css";
import "./styles/desktop.css";
import "./styles/fields.css";
import "./styles/progress.css";
import "./styles/client-workout.css";
import "./styles/exercise-library.css";
import "./styles/user-workouts.css";
import "./styles/assign-exercise.css";
import "./styles/moderation.css";
import "./styles/chat.css";
import "./styles/nutrition.css";
import "./styles/coach-mobile.css";
import { prepareNativeUi } from "./native";
import { rememberWorkoutFromUrl } from "./components/workouts/workoutFormat";

prepareNativeUi();
rememberWorkoutFromUrl();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <UiProvider>
      <App />
    </UiProvider>
  </React.StrictMode>
);
