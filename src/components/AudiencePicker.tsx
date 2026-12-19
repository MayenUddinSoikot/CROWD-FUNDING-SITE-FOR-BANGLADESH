"use client";

import { useState } from "react";
import { AUDIENCES, MIN_POST_PRICE, type Audience } from "@/lib/audience";
import { formatTaka } from "@/lib/format";
import { CREATOR_FEE_PCT } from "@/lib/fees";

/* Who the post is for, and — when it is not for everyone — what it
   costs to read on its own.

   The price only appears once the post is locked, because a post
   anybody can read cannot be sold, and offering the field anyway
   invites people to fill it in and wonder why nothing happened. */

export function AudiencePicker({
  name = "audience",
  priceName = "price",
  defaultAudience = "everyone",
  defaultPrice = null,
  hasExclusiveTier,
}: {
  name?: string;
  priceName?: string;
  defaultAudience?: Audience;
  defaultPrice?: number | null;
  /** False when the creator has not marked any tier as their club. */
  hasExclusiveTier: boolean;
}) {
  const [choice, setChoice] = useState<Audience>(defaultAudience);
  const [price, setPrice] = useState(
    defaultPrice != null ? String(defaultPrice) : ""
  );

  const amount = Number(price);
  const valid = price.trim() !== "" && Number.isFinite(amount) && amount >= MIN_POST_PRICE;

  return (
    <div className="mt-4">
      <input type="hidden" name={name} value={choice} />
      <input type="hidden" name={priceName} value={choice === "everyone" ? "" : price} />

      <p className="text-sm font-bold">Who is this for?</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {AUDIENCES.map((a) => {
          const off = a.key === "exclusive" && !hasExclusiveTier;
          return (
            <label
              key={a.key}
              className={`press flex cursor-pointer flex-col rounded-xl border px-4 py-3 ${
                choice === a.key
                  ? "border-brand bg-brand-tint"
                  : "border-foreground/15 bg-card"
              } ${off ? "opacity-60" : ""}`}
            >
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`${name}_choice`}
                  className="accent-brand"
                  checked={choice === a.key}
                  disabled={off}
                  onChange={() => setChoice(a.key)}
                />
                <span aria-hidden="true">{a.emoji}</span>
                <span className="text-sm font-bold">{a.label}</span>
              </span>
              <span className="mt-1 pl-6 text-xs text-muted">
                {off
                  ? "Mark one of your tiers as the exclusive club first."
                  : a.hint}
              </span>
            </label>
          );
        })}
      </div>

      {choice !== "everyone" ? (
        <div className="mt-3 rounded-xl border border-foreground/15 bg-card p-4">
          <label className="block text-sm font-bold">
            Sell this one post{" "}
            <span className="font-normal text-muted">(optional)</span>
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
              inputMode="numeric"
              placeholder="e.g. 100"
              className="mt-1 w-full rounded-xl border border-foreground/20 bg-card px-4 py-2.5 outline-none focus:border-brand sm:max-w-[12rem]"
            />
          </label>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {price.trim() === "" ? (
              <>
                Leave this empty and the post is for {choice === "fans" ? "supporters" : "the club"} only.
                Put a price and anyone can buy this one post without
                committing to a month.
              </>
            ) : valid ? (
              <>
                Anyone can buy this post for {formatTaka(amount)}. Shohay
                takes {CREATOR_FEE_PCT}%, so you keep about{" "}
                {formatTaka(Math.round(amount * (1 - CREATOR_FEE_PCT / 100)))}{" "}
                before the payment charge.
              </>
            ) : (
              <>The lowest price is {formatTaka(MIN_POST_PRICE)}.</>
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}
