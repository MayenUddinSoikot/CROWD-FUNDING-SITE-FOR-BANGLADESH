"use client";

import { useActionState, useState } from "react";
import { PayRedirect } from "@/components/PayRedirect";
import Link from "next/link";
import { startDonation } from "@/app/campaigns/[slug]/donate-actions";
import { formatTaka } from "@/lib/format";

const DONATE_PRESETS = [50, 100, 500, 1000, 5000, 100000];
const CHA_PRESETS = [20, 50, 100, 200, 500, 1000];
const TIP_PERCENTS = [0, 5, 10, 15];

const inputClass =
  "field-ring mt-1 w-full rounded-xl border border-foreground/15 bg-card px-4 py-3 text-base outline-none";

export function DonationForm({
  campaignId,
  slug,
  variant = "donate",
}: {
  campaignId: string;
  slug: string;
  variant?: "donate" | "creator";
}) {
  const isCreator = variant === "creator";
  const PRESETS = isCreator ? CHA_PRESETS : DONATE_PRESETS;
  const [state, action, pending] = useActionState(startDonation, undefined);
  const [amount, setAmount] = useState<number>(isCreator ? 100 : 500);
  const [custom, setCustom] = useState<string>("");
  const [tipPercent, setTipPercent] = useState<number>(5);
  const [customTip, setCustomTip] = useState<string>("");
  const [donorName, setDonorName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);

  const effectiveAmount = custom ? Math.max(0, Math.round(Number(custom))) : amount;
  // Both the preset pills and the custom box are percentages of the
  // donation, so the custom value can never be mistaken for taka.
  const customPercent = Math.max(0, Math.min(100, Number(customTip) || 0));
  const tip = Math.round(
    (effectiveAmount * (customTip ? customPercent : tipPercent)) / 100
  );
  const total = effectiveAmount + tip;

  // Payments are live: hand them over to the gateway.
  if (state && "payAt" in state && state.payAt) {
    return <PayRedirect url={state.payAt} />;
  }

  if (state && "pledged" in state && state.pledged) {
    return (
      <div className="rounded-2xl bg-brand-tint p-8 text-center shadow-soft">
        <p className="text-lg font-semibold text-brand">
          Thank you! · ধন্যবাদ 💚
        </p>
        <p className="mt-2 text-sm opacity-80">
          Your {formatTaka(state.amount)} donation is recorded and now shows on
          the campaign. (Live card/bKash/Nagad payment is being connected — no
          money is charged yet during testing.)
        </p>
        <Link
          href={`/campaigns/${slug}`}
          className="mt-4 inline-block rounded-full border border-foreground/20 px-5 py-2 text-sm font-semibold hover:border-brand hover:text-brand"
        >
          ← Back to campaign
        </Link>
      </div>
    );
  }

  return (
    <form action={action}>
      <input type="hidden" name="campaign_id" value={campaignId} />
      {/* So the gateway brings them back to this campaign. */}
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="amount" value={effectiveAmount || 0} />
      <input type="hidden" name="tip_amount" value={tip} />

      <p className="text-sm font-semibold">
        {isCreator
          ? "Buy them a cha · চা খাওয়ান ☕"
          : "Enter your donation · দানের পরিমাণ"}
      </p>

      {/* Big amount display */}
      <div className="mt-2 flex items-center rounded-2xl border-2 border-foreground/10 bg-card px-5 py-5 focus-within:border-brand focus-within:shadow-[0_0_0_4px_rgba(17,105,74,0.12)]">
        <span className="text-3xl font-bold opacity-40">৳</span>
        <input
          type="number"
          min={10}
          inputMode="numeric"
          aria-label="Donation amount"
          value={custom || String(amount)}
          onChange={(e) => {
            setCustom(e.target.value);
          }}
          className="w-full bg-transparent pl-2 text-right text-4xl font-bold outline-none"
        />
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {PRESETS.map((value) => {
          const active = !custom && amount === value;
          return (
            <button
              type="button"
              key={value}
              onClick={() => {
                setAmount(value);
                setCustom("");
              }}
              className={`press min-h-[48px] rounded-xl border-2 px-3 text-sm font-bold ${
                active
                  ? "border-brand bg-brand text-white"
                  : "border-foreground/10 bg-card hover:border-brand"
              }`}
            >
              {value === 100000 ? "৳1 lac" : formatTaka(value)}
            </button>
          );
        })}
      </div>

      {/* Tip */}
      <div className="mt-6 rounded-2xl bg-card p-5 shadow-soft">
        <p className="text-sm font-bold">
          Help keep Shohay free{" "}
          <span className="font-medium text-muted">(optional)</span>
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Families raising for someone pay us{" "}
          <b className="text-foreground">nothing</b> — a 0% platform fee — so
          every taka reaches the person who needs it. A small tip covers our
          verification team, our office and the cost of keeping Shohay running
          for people in need.
        </p>
        <p className="font-bengali mt-2 text-xs leading-relaxed text-muted">
          সহায় সম্পূর্ণ বিনামূল্যে — প্রতিটি টাকা অভাবী মানুষের কাছে পৌঁছায়।
          চাইলে সামান্য টিপ দিয়ে আমাদের যাচাই টিম ও অফিস চালু রাখতে সাহায্য করুন।
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {TIP_PERCENTS.map((p) => {
            const active = !customTip && tipPercent === p;
            return (
              <button
                type="button"
                key={p}
                onClick={() => {
                  setTipPercent(p);
                  setCustomTip("");
                }}
                aria-pressed={active}
                className={`press inline-flex min-h-[44px] items-center rounded-full border-2 px-5 text-sm font-bold ${
                  active
                    ? "border-brand bg-brand text-white"
                    : "border-foreground/10 bg-card hover:border-brand"
                }`}
              >
                {p}%
              </button>
            );
          })}

          {/* Custom tip is a PERCENTAGE too, so it can't be misread as taka
              sitting in a row of percentages. */}
          <div
            className={`flex min-h-[44px] items-center gap-0.5 rounded-full border-2 px-4 ${
              customTip
                ? "border-brand bg-brand-tint"
                : "border-foreground/10 bg-background"
            }`}
          >
            <label htmlFor="custom-tip" className="sr-only">
              Custom tip percentage
            </label>
            <input
              id="custom-tip"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              placeholder="Other"
              value={customTip}
              onChange={(e) => setCustomTip(e.target.value)}
              className="w-14 bg-transparent text-base font-bold outline-none"
            />
            <span className="text-base font-bold text-muted">%</span>
          </div>
        </div>

        {tip > 0 ? (
          <p className="mt-3 text-xs font-semibold text-brand-dark">
            Your tip: {formatTaka(tip)}
          </p>
        ) : null}
      </div>

      {/* Donor details */}
      <label className="mt-6 block text-sm font-medium" htmlFor="donor_name">
        Your name (optional)
      </label>
      <input
        id="donor_name"
        name="donor_name"
        value={donorName}
        onChange={(e) => setDonorName(e.target.value)}
        className={inputClass}
      />

      <label className="mt-3 block text-sm font-medium" htmlFor="contact">
        Phone or email · থ্যাংক-ইউ পাঠাতে
      </label>
      <input
        id="contact"
        name="contact"
        required
        value={contact}
        onChange={(e) => setContact(e.target.value)}
        placeholder="01XXXXXXXXX or you@email.com"
        className={inputClass}
      />

      <label className="mt-3 block text-sm font-medium" htmlFor="message">
        Short message (max 25 letters)
      </label>
      <input
        id="message"
        name="message"
        maxLength={25}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Get well soon!"
        className={inputClass}
      />

      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="is_anonymous"
          checked={isAnonymous}
          onChange={(e) => setIsAnonymous(e.target.checked)}
          className="h-4 w-4"
        />
        Donate anonymously · নাম গোপন রাখুন
      </label>

      {/* Totals */}
      <div className="mt-5 rounded-2xl bg-card p-5 text-sm shadow-soft">
        <div className="flex justify-between">
          <span className="opacity-70">Donation</span>
          <span className="font-medium">{formatTaka(effectiveAmount || 0)}</span>
        </div>
        <div className="mt-1 flex justify-between">
          <span className="opacity-70">Shohay tip</span>
          <span className="font-medium">{formatTaka(tip)}</span>
        </div>
        <div className="mt-2 flex justify-between border-t border-foreground/10 pt-2 text-base font-bold">
          <span>Total today</span>
          <span className="text-brand">{formatTaka(total || 0)}</span>
        </div>
      </div>

      {state && "error" in state && state.error ? (
        <p className="mt-3 text-sm text-accent">{state.error}</p>
      ) : null}

      <button
        type="submit"
        disabled={pending || !effectiveAmount}
        className="press mt-5 flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-brand px-6 py-4 text-lg font-bold text-white shadow-brand hover:bg-brand-dark disabled:bg-foreground/20 disabled:text-foreground/50 disabled:shadow-none"
      >
        {pending
          ? "Please wait…"
          : isCreator
            ? `Buy a cha · ${formatTaka(total || 0)} ☕`
            : `Donate ${formatTaka(total || 0)}`}
      </button>
      <p className="mt-2 text-center text-xs opacity-50">
        Secure payment via bKash · Nagad · card (connecting soon)
      </p>
    </form>
  );
}
