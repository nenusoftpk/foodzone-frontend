"use client";
import { forwardRef, useState ,useEffect} from "react";
import { Eye, EyeOff, ImagePlus } from "lucide-react";
import { cn } from "@/utils/cn";
export const Field = ({ label, error, required, hint, children, className }) => (
  <div className={cn("min-w-0", className)}>{label && <label className="label">{label}{required && <span className="text-danger"> *</span>}</label>}{children}{hint && !error && <p className="mt-1 text-[12px] text-muted">{hint}</p>}{error && <p role="alert" className="mt-1 text-[12px] text-danger">{error}</p>}</div>
);
export const TextInput = forwardRef(function TextInput({ className, ...p }, ref) { return <input ref={ref} className={cn("input", className)} {...p} />; });
export const NumberInput = forwardRef(function NumberInput({ className, ...p }, ref) { return <input ref={ref} type="number" inputMode="decimal" step="any" className={cn("input", className)} {...p} />; });
export const TextArea = forwardRef(function TextArea({ className, ...p }, ref) { return <textarea ref={ref} rows={3} className={cn("input", className)} {...p} />; });
export const SelectInput = forwardRef(function SelectInput({ options = [], placeholder, className, ...p }, ref) {
  return <select ref={ref} className={cn("input", className)} {...p}>{placeholder !== undefined && <option value="">{placeholder}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
});
export const PasswordInput = forwardRef(function PasswordInput({ className, ...p }, ref) {
  const [show, setShow] = useState(false);
  return <div className="relative"><input ref={ref} type={show ? "text" : "password"} className={cn("input pr-10", className)} {...p} /><button type="button" aria-label="Toggle password" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>;
});
export const Checkbox = forwardRef(function Checkbox({ label, className, ...p }, ref) { return <label className={cn("flex cursor-pointer items-center gap-2 text-[14px]", className)}><input ref={ref} type="checkbox" className="h-4 w-4 accent-[#FFC400]" {...p} />{label}</label>; });
export function ToggleSwitch({ checked, onChange, label }) {
  return <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex items-center gap-2 text-[14px]"><span className={cn("relative h-5 w-9 rounded-full transition", checked ? "bg-success" : "bg-slate-300")}><span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white transition", checked ? "left-[18px]" : "left-0.5")} /></span>{label}</button>;
}
// Stores a small image as a data URL inside the record (validated for type and size).
export function ImageUpload({ value, onChange, label = "Image", maxKB = 400 }) {
  const [err, setErr] = useState("");
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (value instanceof File) {
      const url = URL.createObjectURL(value);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    // existing Cloudinary URL or data-URL from the server
    setPreview(typeof value === "string" && value ? value : null);
  }, [value]);

  const pick = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) {
      return setErr("Use a PNG, JPG or WebP image.");
    }
    if (f.size > maxKB * 1024) {
      return setErr(`Image must be under ${maxKB} KB.`);
    }
    setErr("");
    onChange(f);                 // ← real File, NOT base64
  };

  return (
    <Field label={label} error={err}>
      <div className="flex items-center gap-3">
        {preview ? (
          <img src={preview} alt="" className="h-14 w-14 rounded-lg object-cover" />
        ) : (
          <span className="grid h-14 w-14 place-items-center rounded-lg bg-slate-100 text-slate-400">
            <ImagePlus />
          </span>
        )}
        <label className="btn btn-outline cursor-pointer">
          Choose
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={pick}
          />
        </label>
        {value && (
          <button
            type="button"
            className="text-[13px] text-danger"
            onClick={() => onChange(null)}
          >
            Remove
          </button>
        )}
      </div>
    </Field>
  );
}
