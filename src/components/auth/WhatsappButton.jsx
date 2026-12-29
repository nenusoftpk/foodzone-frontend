import { FaWhatsapp } from "react-icons/fa6";

const PHONE = "923334571859";
const MESSAGE = "Hello FoodZone, I need some help.";
const HREF = `https://wa.me/${PHONE}?text=${encodeURIComponent(MESSAGE)}`;

export default function WhatsAppButton() {
  return (
    <a
      href={HREF}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact us on WhatsApp"
      className="wa-root group fixed right-4 z-50 flex flex-col items-end gap-2 sm:right-5"
    >
      {/* "Contact Us" chat box */}
      <span className="wa-bubble relative whitespace-nowrap rounded-xl border border-[#25D366]/60 bg-sidebar px-3 py-1.5 text-[12px] font-bold text-white shadow-xl transition-colors group-hover:bg-sidebar-hover">
        Contact Us
        <span className="absolute -bottom-[5px] right-5 h-2.5 w-2.5 rotate-45 border-b border-r border-[#25D366]/60 bg-sidebar group-hover:bg-sidebar-hover" />
      </span>

      {/* Round button */}
      <span className="wa-float relative grid h-14 w-14 place-items-center">
        <span aria-hidden="true" className="wa-ring absolute inset-0 rounded-full border-2 border-[#25D366]" />
        <span aria-hidden="true" className="wa-ring wa-ring-late absolute inset-0 rounded-full border-2 border-[#25D366]" />
        <span className="relative grid h-14 w-14 place-items-center overflow-hidden rounded-full bg-[#25D366] text-white shadow-2xl shadow-[#25D366]/40 ring-2 ring-white transition-transform duration-300 group-hover:scale-110 group-active:scale-95">
          <span aria-hidden="true" className="wa-shine absolute inset-y-0 w-5 bg-white/60 blur-sm" />
          <FaWhatsapp size={32} className="wa-icon relative" />
        </span>
        <span aria-hidden="true" className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-primary" />
      </span>
    </a>
  );
}