import { LoginForm } from "./LoginForm";

export default function Page() {
  return (
    <div className="mx-auto mt-16 max-w-sm space-y-4">
      <h1 className="text-center text-xl font-semibold">📓 Trading Diary</h1>
      <LoginForm />
    </div>
  );
}
