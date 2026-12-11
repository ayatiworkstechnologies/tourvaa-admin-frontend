"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { LuArrowRight as ArrowRight } from "react-icons/lu";
import { NewsletterBannerBlock, fetchContentBlock, subscribeNewsletter } from "@/lib/api/publicClient";
import { mediaUrl } from "@/lib/utils/mediaUrl";

export interface HomeNewsletterBannerProps {
  initialData?: Partial<NewsletterBannerBlock>;
  badge?: string;
  heading?: string;
  subtitle?: string;
  image?: string;
}

export default function HomeNewsletterBanner({
  initialData,
  badge: propBadge,
  heading: propHeading,
  subtitle: propSubtitle,
  image: propImage,
}: HomeNewsletterBannerProps) {
  const [data, setData] = useState<Partial<NewsletterBannerBlock>>(initialData || {});
  const [failedImage, setFailedImage] = useState<string | null>(null);

  useEffect(() => {
    if (initialData && Object.keys(initialData).length > 0) {
      setData(initialData);
      return;
    }

    let active = true;
    fetchContentBlock<NewsletterBannerBlock>("newsletter_banner")
      .then((res) => {
        if (active && res?.data) {
          setData(res.data);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [initialData]);

  const badge = propBadge || data.badge || "Special Offer";
  const heading = propHeading || data.heading || "Get $50 Off Your Next Trip!";
  const subtitle =
    propSubtitle ||
    data.subtitle ||
    "Subscribe to our newsletter for exclusive deals, insider tips, and travel inspiration.";
  const image = mediaUrl(propImage || data.image);

  const [email, setEmail] = useState("");
  const [subscribing, setSubscribing] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || subscribing) return;

    try {
      setSubscribing(true);
      setMessage(null);
      await subscribeNewsletter(email.trim());
      setMessage({
        type: "success",
        text: "Thank you for registering! Special offers and updates are on their way.",
      });
      setEmail("");
    } catch (err: unknown) {
      setMessage({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Registration failed. Please try again.",
      });
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <section className="w-full py-14 sm:py-18">
      <div className="mx-auto max-w-[1400px] px-5">
        <div className="group relative w-full overflow-hidden rounded-[20px] sm:rounded-[24px] bg-[#FFF8F6] border border-pub-accent/25 p-6 sm:p-8 lg:p-10 shadow-xs transition-all">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            {/* Left Content */}
            <div className="max-w-xl text-left">
              {badge && (
                <span className="inline-flex items-center rounded-full bg-pub-accent px-3.5 py-1 text-[11px] sm:text-xs font-semibold text-white shadow-2xs">
                  {badge}
                </span>
              )}
              <h2 className="mt-2.5 text-2xl sm:text-3xl lg:text-[32px] font-semibold text-slate-900 tracking-tight leading-tight">
                {heading}
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 font-normal leading-relaxed max-w-lg">
                {subtitle}
              </p>
            </div>

            {/* Right Registration / Newsletter Form */}
            <div className="w-full lg:max-w-md">
              {image && failedImage !== image && (
                <div className="relative mb-5 aspect-video w-full overflow-hidden rounded-xl">
                  <Image
                    src={image}
                    alt={`${heading} promotional artwork`}
                    fill
                    sizes="(max-width: 1023px) 100vw, 448px"
                    className="object-cover"
                    onError={() => setFailedImage(image)}
                  />
                </div>
              )}
              <form
                onSubmit={handleSubmit}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
              >
                <div className="relative flex-1">
                  <input
                    type="email"
                    required
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="min-h-[52px] w-full rounded-lg border border-pub-accent/25 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus:border-pub-accent transition-colors sm:h-12 sm:min-h-0 sm:py-0 sm:text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={subscribing}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-[10px] bg-pub-primary px-6 py-3 text-sm font-extrabold text-white shadow-[0_8px_18px_rgba(11,31,58,0.2)] transition-all hover:-translate-y-0.5 hover:bg-pub-primary-dark hover:shadow-[0_12px_24px_rgba(11,31,58,0.28)] active:scale-[0.98] disabled:opacity-60 sm:h-12 sm:min-h-0 sm:px-7 sm:py-0 whitespace-nowrap"
                >
                  <span>{subscribing ? "Subscribing..." : "Subscribe"}</span>
                  <ArrowRight
                    size={16}
                    className="transition-transform group-hover:translate-x-0.5"
                  />
                </button>
              </form>

              {message && (
                <p
                  className={`mt-2 text-xs font-semibold ${
                    message.type === "success"
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }`}
                >
                  {message.text}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

