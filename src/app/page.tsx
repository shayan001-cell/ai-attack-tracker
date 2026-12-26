import { Card } from "@/components/ui";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-3xl font-bold text-slate-950">AI Attack Tracker</h1>
      <Card>
        <h2 className="mb-2 text-xl font-semibold">The public dashboard is not built yet</h2>
        <p className="text-slate-800">
          This site will show verified incidents of attacks that use AI and attacks on AI systems.
          No incidents have been published. The dashboard, map and charts arrive in a later build
          stage.
        </p>
      </Card>
    </div>
  );
}
