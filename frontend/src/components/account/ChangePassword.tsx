import { useState, type FormEvent } from "react";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getApiErrorMessage } from "../../utils/errors";
import Button from "../ui/Button";

export default function ChangePassword() {
  const { toast } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    api.put("/users/me/password", { current, next }).then(
      () => { toast({ tone: "success", title: "Password changed" }); setCurrent(""); setNext(""); },
      (err) => toast({ tone: "error", title: getApiErrorMessage(err, "Could not change the password.") }),
    );
  };
  return (
    <form className="sc-panel sc-password" onSubmit={submit}>
      <h2>Change password</h2>
      <label>Current password<input className="input" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
      <label>New password<input className="input" type="password" autoComplete="new-password" required minLength={6} maxLength={72} value={next} onChange={(e) => setNext(e.target.value)} /></label>
      <Button type="submit">Update password</Button>
    </form>
  );
}
