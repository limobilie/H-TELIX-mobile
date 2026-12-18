import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { chargerCache, definirLangueActive, enregistrerLangue, lireLangue, surTraductions, traduire, traduireAuto, type Lang } from "@/lib/i18n";

type Vars = Record<string, string | number>;

type LangContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Traduit un texte français (avec variables {nom}). */
  T: (texte: string, vars?: Vars) => string;
  /** Traduction des textes passés aux composants communs (ignore les textes chiffrés). */
  Tauto: (texte: string | undefined | null) => string;
};

const LangContext = createContext<LangContextValue | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("fr");
  // Incrémenté à l'arrivée de traductions : nouveau rendu des textes.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let actif = true;
    Promise.all([lireLangue(), chargerCache()]).then(([l]) => {
      if (actif) {
        definirLangueActive(l);
        setLangState(l);
        setVersion((v) => v + 1);
      }
    });
    const off = surTraductions(() => setVersion((v) => v + 1));
    return () => {
      actif = false;
      off();
    };
  }, []);

  const setLang = useCallback((l: Lang) => {
    definirLangueActive(l);
    setLangState(l);
    enregistrerLangue(l);
  }, []);

  const value = useMemo<LangContextValue>(
    () => ({
      lang,
      setLang,
      T: (texte, vars) => traduire(lang, texte, vars),
      Tauto: (texte) => traduireAuto(lang, texte),
    }),
    // version : la fonction change quand de nouvelles traductions arrivent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, setLang, version],
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

/** Hors fournisseur (tests, écrans isolés) : français tel quel. */
const PAR_DEFAUT: LangContextValue = {
  lang: "fr",
  setLang: () => {},
  T: (texte, vars) => traduire("fr", texte, vars),
  Tauto: (texte) => texte ?? "",
};

export function useT(): LangContextValue {
  return useContext(LangContext) ?? PAR_DEFAUT;
}
