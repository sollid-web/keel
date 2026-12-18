import { createFileRoute } from "@tanstack/react-router";
import { KeelConsole } from "@/components/keel/console";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return <KeelConsole />;
}
