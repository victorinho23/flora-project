// src/shared/components/Input.jsx
// Campo de texto reutilizable con label, variantes y mensaje de error
// si es de contraseña trae el ojito para ver lo que se escribe
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function Input({
    label,
    error,
    htmlFor,
    type = "text",
    variant="latte",
    size="lg",
    fullWidth = false,
    width,
    ...props

}){
    const variants = {
        latte: `bg-bg-w border border-bd-s400 text-br-s950 placeholder:text-br-s500 shadow-m3-1 focus:border-bd-t900 focus:ring-2 focus:ring-m3-focus`,
        cafe: `bg-bg-s900 border border-bd-p400 text-bg-w placeholder:text-br-p300 [color-scheme:light] [&::-webkit-calendar-picker-indicator]:invert focus:border-bd-t900 focus:ring-2 focus:ring-fc-t200`,
        caramelo: `bg-bg-t50 border border-bd-t900 text-br-t900 font-bold shadow-m3-1 focus:border-bd-t900 focus:ring-2 focus:ring-m3-focus`,
    }

    const labelColors = {
        latte: `text-br-s900 text-sm! font-semibold`,
        cafe: `text-br-p100 text-sm! font-semibold`,
        caramelo: `text-br-s900 text-sm! font-semibold`,
    }

    const sizes = {
        // Material 3: 56 en formularios (lg) y minimo 48 en los compactos de filtros (sm, md)
        sm: `h-12`,
        md: `h-12`,
        lg: `h-14`,
    }

    // contraseña visible o escondida (solo cuando type es "password")
    const [showPassword, setShowPassword] = useState(false);
    const isPassword = type === "password";

    return(
        <div className={width ?? (fullWidth ? "w-full" : "w-80")}>
            <label 
                htmlFor={htmlFor}
                className={`
                    block text-caption
                    ${labelColors[variant] ?? "text-secondary"}
                    ${size === "sm" ? "-mb-1" : size === "md" ? "mb-0" : "mb-1"}
                    ${error ? "border-m3-error" : ""}
                `}
            >
            {label} 
            </label>

            <div className="relative grid items-center">
                <div 
                    className="absolute inset-0"   
                    onMouseDown={(e) =>{
                        e.preventDefault();
                        e.currentTarget.nextSibling.focus();
                    }}
                />
               
                <input 
                    id={htmlFor}
                    type={isPassword && showPassword ? "text" : type}
                    error={error}
                    className={`
                        relative w-full rounded-m3-xs border text-body
                        transition-all duration-300
                        focus:outline-none ${size === "sm" ? "px-2" : "px-4"} focus:ring-2 focus:ring-m3-focus focus:ring-m3-focus
                        ${variants[variant]}
                        ${sizes[size]}
                        ${error ? "border-2 border-m3-error!" : "border"}
                        ${isPassword ? "pr-14" : ""}
                    `}
                    {...props}
                />

                {/* ojito: muestra u oculta la contraseña */}
                {isPassword && (
                    <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                        aria-pressed={showPassword}
                        className={`m3-state absolute right-1 top-0 ${sizes[size]} w-12 grid place-items-center rounded-m3-full text-br-s800 hover:text-br-t900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-focus`}
                    >
                        {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                )}

                <div>
                    {error && (
                        <p className="text-sm place-self-start inline-block mt-1 px-2 py-0.5 rounded bg-m3-error-container text-m3-on-error-container font-medium">{error}</p>
                    )}
                </div>
            </div>
        </div>
    )
}