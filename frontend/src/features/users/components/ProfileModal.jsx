// src/features/users/components/ProfileModal.jsx
// Mi perfil: los datos de la cuenta de la sesion en una ventana (ya no es una pagina aparte)
// se abre desde el menu de la barra o desde el buscador
import { useEffect, useState } from "react";
import { UserRound, Sun, Moon, MonitorSmartphone } from "lucide-react";
import DetailModal from "@/shared/components/DetailModal";
import { UserDetails } from "./UserDetails";
import { getUserById, toUserView } from "../services/userServices";
import { getSessionUser } from "@/features/auth/services/logoutService";
import { useTheme, setThemePreference } from "@/shared/services/themeService";

// opciones del tema que se ven en Mi perfil
const THEMES = [
    { id: "auto", label: "Automático", icon: MonitorSmartphone },
    { id: "light", label: "Claro", icon: Sun },
    { id: "dark", label: "Oscuro", icon: Moon },
];

export default function ProfileModal({ open, onClose }) {
    const [user, setUser] = useState(null);
    const [error, setError] = useState("");
    const { preference } = useTheme();

    // se piden los datos cada vez que se abre, asi se ven los cambios recien guardados
    useEffect(() => {
        const id = getSessionUser()?.id;
        if (!open || !id) return;
        let alive = true;
        getUserById(id)
            .then((data) => alive && setUser(toUserView(data)))
            .catch((err) => alive && setError(err.message));
        return () => { alive = false; };
    }, [open]);

    return (
        <DetailModal
            open={open}
            onClose={onClose}
            icon={UserRound}
            title="Mi perfil"
            subtitle={user?.userEmail}
            size="max-w-6xl"
            bodyClassName="grid-cols-1"
            footer={false}
        >
            {/* tema de la app: es una preferencia de cada persona en este navegador */}
            <section className="flex flex-wrap items-center justify-between gap-4 mx-1 mb-2 p-4 rounded-m3-lg border border-bd-s100 bg-bg-w">
                <div>
                    <h3 className="text-m3-title-small font-bold text-br-s950">Tema</h3>
                    <p className="text-m3-body-medium text-br-s800">Automático usa el modo claro u oscuro de tu celular o computador.</p>
                </div>
                <div role="radiogroup" aria-label="Tema de la app" className="inline-flex rounded-m3-full border border-m3-outline overflow-hidden">
                    {THEMES.map(({ id, label, icon: Icon }) => (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={preference === id}
                            onClick={() => setThemePreference(id)}
                            className={`m3-state relative flex items-center gap-1.5 h-12 px-4 text-m3-label-large font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-m3-focus ${preference === id ? "bg-m3-secondary-container text-m3-on-secondary-container" : "bg-transparent text-m3-on-surface"}`}
                        >
                            <Icon size={18} aria-hidden="true" />
                            {label}
                        </button>
                    ))}
                </div>
            </section>

            {user ? (
                <UserDetails key={user.id} user={user} from="/profile" />
            ) : (
                <p className="p-6 text-center text-br-s950 font-semibold">{error || "Cargando tu perfil..."}</p>
            )}
        </DetailModal>
    );
}
