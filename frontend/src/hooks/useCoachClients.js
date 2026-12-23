import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useUi } from "../components/ui";
import { coachRecurringTodoValidFrom } from "../utils/workoutCalendar";

const NO_CLIENT = { programs: [], metrics: [], trainingDays: [], todos: [] };

/** Сохранённые комментарии тренера к заданиям клиента: { id задания: текст }. */
function commentsFromTodos(todos) {
  const comments = {};
  for (const todo of todos) {
    const text = String(todo.coach_comment ?? "").trim();
    if (text) comments[todo.id] = text;
  }
  return comments;
}

/** Клиенты тренера и всё, что относится к открытому сейчас клиенту. */
export function useCoachClients({ setError }) {
  const { confirm, toast } = useUi();
  const [clients, setClients] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [clientData, setClientData] = useState(NO_CLIENT);
  const [comments, setComments] = useState({});

  async function reloadClients() {
    try {
      setClients((await api.getMyClients()) || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    reloadClients();
    api
      .getExercises()
      .then((list) => setExercises(list || []))
      .catch((err) => setError(err.message));
  }, []);

  async function openClient(clientId) {
    try {
      setError("");
      const [programs, metrics, trainingDays, todos] = await Promise.all([
        api.getPrograms(clientId),
        api.getMetrics(clientId),
        api.getTrainingDays(clientId),
        api.getWorkoutTodos(clientId),
      ]);
      setClientData({ programs, metrics, trainingDays, todos });
      setComments(commentsFromTodos(todos));
      setSelectedId(String(clientId));
    } catch (err) {
      setError(err.message);
    }
  }

  function closeClient() {
    setSelectedId("");
    setClientData(NO_CLIENT);
    setComments({});
  }

  /** Добавляет упражнение на каждый выбранный день; возвращает дни, на которые добавить не удалось. */
  async function assignExercise({ weekdays, ...exercise }, selectedDate) {
    const failedDays = [];
    let error = "";
    for (const plannedWeekday of weekdays) {
      try {
        await api.createWorkoutTodo({
          ...exercise,
          clientId: Number(selectedId),
          plannedWeekday,
          validFrom: coachRecurringTodoValidFrom(selectedDate, plannedWeekday),
          description: null,
        });
      } catch (err) {
        failedDays.push(plannedWeekday);
        error = err.message;
      }
    }
    if (failedDays.length < weekdays.length) await openClient(selectedId);
    return { failedDays, error };
  }

  async function deleteTodo(todoId) {
    try {
      setError("");
      const isConfirmed = await confirm({
        title: "Удалить упражнение из плана?",
        text: "Клиент больше не увидит его в этот день. Отменить удаление нельзя.",
        confirmLabel: "Удалить упражнение",
        danger: true,
      });
      if (!isConfirmed) return;
      await api.deleteWorkoutTodo(Number(todoId));
      await openClient(selectedId);
    } catch (err) {
      setError(err.message);
    }
  }

  /** date — день, на котором открыто упражнение (ГГГГ-ММ-ДД): клиент увидит его в чате. */
  async function saveComment(todoId, date) {
    try {
      setError("");
      await api.setWorkoutTodoCoachComment(todoId, { coachComment: comments[todoId] || "", date });
      toast("Комментарий отправлен клиенту в чат");
      await openClient(selectedId);
    } catch (err) {
      setError(err.message);
    }
  }

  return {
    clients,
    reloadClients,
    exercises,
    selectedId,
    selected: clients.find((client) => String(client.id) === selectedId),
    ...clientData,
    openClient,
    closeClient,
    comments,
    setComment: (todoId, text) => setComments((prev) => ({ ...prev, [todoId]: text })),
    saveComment,
    assignExercise,
    deleteTodo,
  };
}
