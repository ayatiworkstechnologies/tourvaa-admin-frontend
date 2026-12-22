"use client";

import React, { useEffect, useId, useState } from "react";
import { useSectionCopy, text } from "./useSectionCopy";
import { LuChevronDown as ChevronDown } from "react-icons/lu";
import { fetchHelpCentre } from "@/lib/api/publicClient";
import { FAQS } from "./homeTypes";

const INITIAL_VISIBLE_FAQS = 4;

export interface FaqItem {
  question: string;
  answer: string;
}

export interface HomeFaqSectionProps {
  initialFaqs?: FaqItem[];
}

export default function HomeFaqSection({ initialFaqs }: HomeFaqSectionProps) {
  const copy = useSectionCopy("faq_section");
  const [faqs, setFaqs] = useState<FaqItem[]>(initialFaqs || FAQS);
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const [openIndex, setOpenIndex] = useState<number | null>(1); // Question 2 open by default as shown in mockup

  // Fast independent data loading
  useEffect(() => {
    if (initialFaqs && initialFaqs.length > 0) {
      setFaqs(initialFaqs);
      return;
    }

    let active = true;

    fetchHelpCentre()
      .then((helpResult) => {
        if (!active) return;
        if (helpResult && helpResult.length > 0) {
          const cmsFaqs = helpResult
            .filter((h) => h.is_active !== false)
            .map((h) => ({ question: h.question, answer: h.answer }));
          if (cmsFaqs.length > 0) setFaqs(cmsFaqs);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [initialFaqs]);

  const toggle = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  };

  return (
    <section className="relative w-full overflow-hidden py-14 sm:py-18 bg-gradient-to-b from-white via-[#FDF5F5] to-[#FBECEA]">
      <div className="relative z-10 mx-auto max-w-[1400px] px-5">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-semibold text-slate-950 text-center tracking-tight mb-5 sm:mb-7">
            {text(copy.title, "Frequently Asked Questions")}
          </h2>

          <div id={listId} className="space-y-3.5">
            {(showAll ? faqs : faqs.slice(0, INITIAL_VISIBLE_FAQS)).map((faq, index) => {
              const isOpen = openIndex === index;
              return (
                <div
                  key={faq.question}
                  className={`transition-all duration-300 ease-out ${
                    isOpen
                      ? "rounded-2xl border border-blue-200 bg-blue-50/30 p-5 sm:p-6 shadow-sm ring-1 ring-blue-100"
                      : "rounded-2xl border border-slate-200/80 bg-white px-5 sm:px-6 py-4 sm:py-5 hover:border-slate-300 hover:bg-slate-50/60 hover:shadow-xs"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggle(index)}
                    className="flex w-full items-center justify-between gap-4 text-left font-bold text-slate-900 text-sm sm:text-base focus:outline-none group cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <span
                      className={`transition-colors duration-200 ${
                        isOpen
                          ? "text-slate-950 font-bold"
                          : "text-slate-900 font-semibold group-hover:text-pub-secondary"
                      }`}
                    >
                      {faq.question}
                    </span>
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all duration-300 ease-out ${
                        isOpen
                          ? "bg-[#d95d2c] text-white shadow-sm rotate-180 scale-105"
                          : "text-[#d95d2c] bg-slate-100/80 group-hover:bg-pub-secondary/10 group-hover:scale-110"
                      }`}
                    >
                      <ChevronDown size={16} />
                    </span>
                  </button>

                  {isOpen && (
                    <div className="mt-3.5 pt-1 text-xs sm:text-sm text-slate-600 leading-relaxed font-normal animate-in fade-in-50 slide-in-from-top-1.5 duration-300 ease-out">
                      <p>{faq.answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {faqs.length > INITIAL_VISIBLE_FAQS && (
            <div className="mt-5 text-center">
              <button type="button" aria-expanded={showAll} aria-controls={listId}
                className="rounded-sm text-sm font-semibold text-pub-primary underline underline-offset-4 hover:text-pub-secondary focus-visible:outline-2 focus-visible:outline-offset-4"
                onClick={() => {
                  if (showAll && openIndex !== null && openIndex >= INITIAL_VISIBLE_FAQS) setOpenIndex(null);
                  setShowAll(!showAll);
                }}>
                {showAll ? "Show fewer FAQs" : "View all FAQs"}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
