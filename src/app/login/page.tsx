import { LoginForm } from "./LoginForm";

export default function Page() {
  return (
    <div className="mx-auto mt-16 max-w-sm space-y-4">
      <div className="text-center">
        <h1 className="text-3xl font-semibold">Trading Journal</h1>
        <p className="hand mt-1 text-ink-soft">patience pays.</p>
      </div>
      <LoginForm />
    </div>
  );
}
