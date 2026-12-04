import { useTranslation } from "react-i18next";

/** Marks features that use an AI agent (with the user's key or Ollama). Blue, like everything the AI does. */
export function AiPlanBadge() {
  const { t } = useTranslation();
  return (
    <span className="rounded-full bg-blue-wash px-1.5 py-px text-[10.5px] font-semibold whitespace-nowrap text-pencil-blue">
      {t("aiPlan.badge")}
    </span>
  );
}
