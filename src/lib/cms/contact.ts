export interface OfficeLocation {
  id: string;
  country: string;
  city: string;
  addressLine1: string;
  addressLine2: string;
  lat: number;
  lng: number;
}

export const OFFICES: OfficeLocation[] = [
  {
    id: "nz",
    country: "New Zealand",
    city: "Auckland",
    addressLine1: "Level 3, 28 Harbour View Road",
    addressLine2: "Auckland 1010, New Zealand",
    lat: -36.8485,
    lng: 174.7633,
  },
  {
    id: "lk",
    country: "Sri Lanka",
    city: "Colombo",
    addressLine1: "Level 2, 45 Lotus Avenue",
    addressLine2: "Colombo 00300, Sri Lanka",
    lat: 6.9271,
    lng: 79.8612,
  },
  {
    id: "in",
    country: "India",
    city: "Chennai",
    addressLine1: "Suite 204, 18 Green Park Road",
    addressLine2: "Chennai, Tamil Nadu 600028, India",
    lat: 13.0827,
    lng: 80.2707,
  },
];

export interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export const DEFAULT_FAQS: FaqItem[] = [
  {
    id: "booking",
    category: "RESERVATIONS",
    question: "How do I book a tour package with Tourvaa?",
    answer:
      "Booking with Tourvaa is effortless. Simply browse our curated destinations, select your preferred departure date, choose between small group or private tailor-made options, and complete our secure checkout. You'll receive instant booking confirmation and direct access to your tour operator conversation dashboard.",
  },
  {
    id: "cancellation",
    category: "CANCELLATION & REFUNDS",
    question: "What is your cancellation and refund policy?",
    answer:
      "You can cancel your booking up to 14 days before your departure date for a full refund. For cancellations made between 7 to 13 days prior, we offer a 50% refund. Unfortunately, cancellations made within 7 days of the tour start date are non-refundable. Please read our detailed Terms & Conditions for specific destination and partner policies.",
  },
  {
    id: "group-discounts",
    category: "GROUPS & CUSTOM",
    question: "Are group discounts available for larger bookings?",
    answer:
      "Yes! We offer dedicated group pricing for parties of 6 or more travelers. Contact our specialist travel operations team or select the group inquiry option during tour selection for bespoke rates and tailored arrangements.",
  },
  {
    id: "insurance",
    category: "SAFETY & MEDICAL",
    question: "Does Tourvaa provide comprehensive travel insurance?",
    answer:
      "While our packages include full operational ground support and vetted local tour leaders, comprehensive travel medical insurance is strongly recommended for all journeys. You can easily add comprehensive insurance during checkout or through our accredited travel partners.",
  },
  {
    id: "payment-methods",
    category: "PAYMENTS",
    question: "What payment methods do you accept?",
    answer:
      "We accept all major credit and debit cards (Visa, MasterCard, American Express), bank wire transfers, and regional payment gateways with 256-bit bank-grade encryption and zero hidden fees.",
  },
  {
    id: "visa-assistance",
    category: "BORDER & VISAS",
    question: "Do you offer visa assistance for international tours?",
    answer:
      "Yes, our destination teams provide official visa support letters, confirmed itinerary documentation, and tailored entry guidance for your embassy or e-Visa application upon booking confirmation.",
  },
];

export const OFFICE_CONTACT_META: Record<string, { phone: string; email: string; hours: string; timeZone: string }> = {
  nz: {
    phone: "+64 9 887 9200",
    email: "nz.support@tourvaa.com",
    hours: "Mon – Fri, 9:00 AM – 5:30 PM NZST",
    timeZone: "Auckland (UTC+12)",
  },
  lk: {
    phone: "+94 11 234 5670",
    email: "colombo@tourvaa.com",
    hours: "Mon – Fri, 9:00 AM – 6:00 PM IST",
    timeZone: "Colombo (UTC+5:30)",
  },
  in: {
    phone: "+91 44 4890 1200",
    email: "india.support@tourvaa.com",
    hours: "Mon – Sat, 9:30 AM – 6:30 PM IST",
    timeZone: "Chennai (UTC+5:30)",
  },
};

export const DEFAULT_HERO = {
  button_label: "Send a Message",
  image_alt: "Tourvaa travel support team",
  badge_label: "24/7 Global Traveler Concierge",
  response_time_text: "Response < 2h",
  heading: "We're Here to Help You Explore the World",
  subtitle: "Have questions about an upcoming tour, custom private itinerary, or existing reservation? Our global team is available around the clock to support your journey.",
  background_image: "/images/contact-support-team.png",
};

export type SupportCardItem = {
  eyebrow?: string;
  title?: string;
  description?: string;
  button_label?: string;
  button_url?: string;
};
export const DEFAULT_SUPPORT_CARDS: Required<SupportCardItem>[] = [
  { eyebrow: "Existing Reservation", title: "Questions About Your Booking?", description: "Connect directly with your verified tour operator through your personal dashboard for real-time itinerary updates, pickup details, and luggage guidance.", button_label: "Manage My Bookings", button_url: "/customer/bookings" },
  { eyebrow: "Instant Chat Assistance", title: "Chat With Concierge Scout", description: "Chat 24/7 with Scout, our intelligent travel assistant, or connect instantly with a human destination specialist for immediate booking answers.", button_label: "Launch Live Chat", button_url: "" },
  { eyebrow: "Self-Service Library", title: "Help & Knowledge Base", description: "Browse detailed guides on visas, packing essentials, payment safety, flexible cancellation policies, and partner supplier guidelines.", button_label: "Browse Knowledge Base", button_url: "/help-centre" },
];

export const DEFAULT_CHANNELS = {
  phone_label: "International Booking Hotline",
  email_label: "Email Support",
  hours_label: "Live Operations Response",
  copy_label: "Copy email address",
  badge_text: "Verified Concierge Support",
  heading: "Get in Touch Directly",
  subtitle: "Whether you are planning an expedition or have questions regarding an existing booking, our specialists are ready to guide you.",
  contact_email: "",
  phone_display: "+64 9 887 9200 (Global Toll-Free)",
  phone_href: "+6498879200",
  phone_hint: "Available 24/7 in English, French & Spanish",
  hours_value: "24 Hours / 7 Days a Week",
  hours_hint: "Dedicated in-trip emergency dispatch line",
  guarantee_title: "Traveler Protection Guarantee",
  guarantee_text: "100% verified operators & encrypted booking protection.",
};

export const DEFAULT_FAQ_HEADING = { eyebrow: "INSTANT ANSWERS", heading: "Frequently Asked Questions", subtitle: "Quick solutions to the most common queries from travelers and partners." };

export type PartnerItem = { badge?: string; title?: string; description?: string; image?: string; button_label?: string; button_url?: string };
export const DEFAULT_PARTNERS: Required<PartnerItem>[] = [
  { badge: "Tour Suppliers", title: "Tour Operators", description: "List Adventures: Apply to join our vetted supplier network and showcase your multi-day expeditions.", image: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=600&q=80", button_label: "Supplier Portal", button_url: "/supplier-portal/login?tab=register" },
  { badge: "Travel Advisors", title: "Travel Agents", description: "Agent Bookings: Unlock top-tier net rates, commission tracking, and client itinerary builders.", image: "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=600&q=80", button_label: "Agent Login", button_url: "/agent-portal/login?tab=register" },
  { badge: "API & Distribution", title: "Enterprise Solutions", description: "Distribution API: Seamlessly connect Tourvaa inventory into your OTAs, airline loyalty, or white-label platforms.", image: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=600&q=80", button_label: "Explore API Docs", button_url: "/contact#contact-form-section" },
  { badge: "Press Room", title: "Media & Press", description: "Press Kit & Data: Access travel trend reports, press releases, high-res photography, and executive interviews.", image: "https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&w=600&q=80", button_label: "Brand Assets", button_url: "/about" },
];
export const DEFAULT_PARTNERS_HEADING = { eyebrow: "PARTNERSHIP CHANNELS", heading: "Dedicated Solutions for Industry Partners", subtitle: "Specialized business portals and rapid support desks for operators, travel agencies, and media." };

export type OfficeItem = {
  office_id?: string;
  location?: string;
  address_line1?: string;
  address_line2?: string;
  phone?: string;
  hours?: string;
  timezone?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
};

export const DEFAULT_OFFICES_HEADING = { active_label: "Active Pin", selected_label: "Selected", eyebrow: "GLOBAL FOOTPRINT", heading: "Our Regional Headquarters", subtitle: "Local knowledge. Worldwide coordination. Select an office below to inspect our regional headquarters and operational contact details." };

export const DEFAULT_FORM = {
  "title": "Send Us a Message",
  "intro": "Fill in your journey details below and our team will get back to you promptly.",
  "question": "Do you have an existing booking reference?",
  "no": "No, I am planning a new trip",
  "yes": "Yes, I have an active reservation",
  "name": "Full Name",
  "name_hint": "e.g. Alex Henderson",
  "phone": "Phone Number",
  "phone_hint": "e.g. 98765 43210",
  "phone_help": "Select the country code, then enter the local mobile number.",
  "email": "Email Address",
  "email_hint": "alex.henderson@example.com",
  "topic": "Topic / Subject",
  "topic_general": "General Question",
  "topic_booking": "Booking Assistance",
  "topic_group": "Custom / Private Group Tour",
  "topic_partner": "Operator / Supplier Partnership",
  "topic_feedback": "Feedback / Help Desk",
  "message": "How Can We Help You?",
  "message_hint": "Tell us about your destination plans, travel dates, or specific questions...",
  "button": "Send Message to Concierge",
  "sending": "Transmitting inquiry...",
  "success_title": "Message Successfully Dispatched!",
  "success_before": "Thank you for contacting Tourvaa. A dedicated expedition planner has received your message and will reply to",
  "success_after": "within 2 hours.",
  "again": "Send Another Inquiry",
  "country_label": "Select phone country",
  "name_required": "Enter your full name.",
  "name_short": "Enter at least 2 characters.",
  "email_required": "Enter your email address.",
  "email_invalid": "Enter a valid email address.",
  "message_required": "Tell us how we can help.",
  "message_short": "Enter at least 10 characters so we can help."
};

export const CONTACT_DEFAULTS: Record<string, Record<string, unknown>> = {
  contact_page_hero: DEFAULT_HERO,
  contact_page_form: DEFAULT_FORM,
  contact_page_channels: DEFAULT_CHANNELS,
  contact_page_inquiry: {
    ...DEFAULT_CHANNELS,
    ...Object.fromEntries(Object.entries(DEFAULT_FORM).map(([key, value]) => ["form_" + key, value])),
  },
  contact_page_support_cards: { items: DEFAULT_SUPPORT_CARDS },
  contact_page_partners: { ...DEFAULT_PARTNERS_HEADING, items: DEFAULT_PARTNERS },
  contact_page_faqs: { ...DEFAULT_FAQ_HEADING, items: DEFAULT_FAQS },
  contact_page_offices: {
    ...DEFAULT_OFFICES_HEADING,
    items: OFFICES.map((office) => ({
      office_id: office.id, location: `${office.city}, ${office.country}`,
      address_line1: office.addressLine1, address_line2: office.addressLine2,
      latitude: office.lat, longitude: office.lng,
      phone: OFFICE_CONTACT_META[office.id].phone, hours: OFFICE_CONTACT_META[office.id].hours,
      timezone: OFFICE_CONTACT_META[office.id].timeZone,
    })),
  },
};
