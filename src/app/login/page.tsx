import { LoginForm } from "./LoginForm";

export default function Page() {
  return (
    <div className="mx-auto mt-16 max-w-xs">
      <div className="mb-6 text-center">
        <div className="text-5xl" aria-hidden>📓</div>
        <h1 className="mt-3 text-2xl font-bold">Trading Journal</h1>
      </div>
      <LoginForm />
    </div>
  );
}
