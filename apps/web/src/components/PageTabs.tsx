export function PageTabs({
  label,
  tabs,
  active,
  onChange,
}: {
  label: string;
  tabs: { value: string; label: string }[];
  active: string;
  onChange: (value: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="inline-flex w-full gap-2 rounded-full border border-zinc-200/80 bg-white p-1.5 sm:w-auto"
    >
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={active === tab.value}
          onClick={() => onChange(tab.value)}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center rounded-full px-3 text-sm font-semibold transition sm:flex-initial sm:px-5 sm:text-base ${
            active === tab.value
              ? 'bg-[#155E3E] text-white'
              : 'text-zinc-600 hover:bg-emerald-50 hover:text-[#155E3E]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
