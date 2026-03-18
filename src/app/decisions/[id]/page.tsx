import { DecisionScreen } from "@/components/decisions/decision-screen";

export default async function DecisionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DecisionScreen decisionId={id} />;
}
