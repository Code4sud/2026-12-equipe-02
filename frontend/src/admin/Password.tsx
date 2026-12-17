import { useEffect, useState } from "react";
import { api } from "../api";

export function Password({ personal = false }: { personal?: boolean }) {
  const [value, set] = useState(""),
    [visible, toggle] = useState(false),
    [message, show] = useState(""),
    [repeat, confirm] = useState("");
  const rules = [
    value.length >= 20,
    /[A-Z]/.test(value),
    /[a-z]/.test(value),
    /[0-9]/.test(value),
    /[^a-zA-Z0-9\s]/.test(value),
  ];
  async function generate() {
    try {
      const result = await api<{ value: string }>("password/generate", {});
      set(result.value);
      confirm("");
      show("");
    } catch (e) {
      show(String(e));
    }
  }
  useEffect(() => {
    if (!personal) generate();
  }, []);
  return (
    <section className="passwordBox">
      <label>
        {personal ? "Nouveau mot de passe" : "Mot de passe temporaire"}
        <input
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          required
          maxLength={128}
          value={value}
          onChange={(e) => {
            set(e.target.value);
            show("");
          }}
          ref={(el) => {
            el?.setCustomValidity(
              rules.every(Boolean) ? "" : "Respectez les cinq critères.",
            );
          }}
        />
      </label>
      <meter min={0} max={5} value={rules.filter(Boolean).length} />{" "}
      {rules.every(Boolean)
        ? "Robuste"
        : "20 caractères minimum, majuscule, minuscule, chiffre et caractère spécial"}
      {personal && (
        <label>
          Confirmation du nouveau mot de passe
          <input
            required
            autoComplete="new-password"
            type={visible ? "text" : "password"}
            value={repeat}
            onChange={(e) => confirm(e.target.value)}
            ref={(el) => {
              el?.setCustomValidity(
                value === repeat
                  ? ""
                  : "Les deux saisies doivent correspondre.",
              );
            }}
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {[
          [visible ? "Masquer" : "Afficher", () => toggle(!visible)],
          [
            personal
              ? "Générer un mot de passe robuste"
              : "Générer un nouveau mot de passe",
            generate,
          ],
          [
            "Copier le mot de passe",
            async () => {
              try {
                await navigator.clipboard.writeText(value);
                show("Copié dans le presse-papiers");
              } catch {
                show(
                  "Copie indisponible. Affichez le mot de passe pour le copier manuellement.",
                );
              }
            },
          ],
        ].map(([label, action]) => (
          <button
            type="button"
            className="secondary"
            key={String(label)}
            onClick={action as () => void}
          >
            {String(label)}
          </button>
        ))}
      </div>
      <small role="status">{message}</small>
    </section>
  );
}
export function FirstLogin() {
  const [error, fail] = useState(""),
    [busy, set] = useState(false);
  return (
    <div className="login min-h-screen grid place-items-center">
      <article className="max-w-lg">
        <h1>Définir votre nouveau mot de passe</h1>
        <p>Remplacez votre mot de passe temporaire pour accéder à STOCK-IA.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            set(true);
            try {
              await api(
                "password/change",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
              location.replace("/");
            } catch (e) {
              fail(String(e));
              set(false);
            }
          }}
        >
          <Password personal />
          <p role="alert">{error}</p>
          <button disabled={busy}>Enregistrer mon mot de passe</button>
        </form>
        <button
          className="secondary"
          onClick={async () => {
            await api("logout", {});
            location.replace("/");
          }}
        >
          Déconnexion
        </button>
      </article>
    </div>
  );
}
