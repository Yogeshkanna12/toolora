import { Plus } from "lucide-react";

export function Faq({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((item) => (
        <details key={item.question} className="group">
          <summary className="flex items-center justify-between gap-6 py-5 font-ui font-semibold list-none">
            {item.question}
            <Plus aria-hidden className="size-5 shrink-0 text-accent transition-transform duration-200 group-open:rotate-45" />
          </summary>
          <p className="max-w-2xl pb-6 leading-relaxed text-muted">{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
