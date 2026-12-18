/**
 * Reçu HTML d'une facture — copie fidèle de buildRecuHtml
 * (web/app/admin/facturation/page.tsx) : même rendu à l'impression et dans
 * le PDF envoyé par email. Toute modification du reçu sur le site doit être
 * reportée ici.
 */

export type ModeFacturation = "nuitee" | "mensuel" | "heure";

export type FactureRecu = {
  facNumero: string;
  source: "reservation" | "checkin_digital" | "libre";
  modeFacturation: ModeFacturation;
  statutLibelle: string;
  created_at: string;
  date_arrivee: string;
  date_depart: string;
  nb_nuits: number;
  dureeHeures: number;
  montant_total: number;
  tarifNuit: number;
  clientNom: string;
  clientTel: string | null;
  clientEmail: string;
  chambreInfo: string;
  chambreType: string;
  moyen_paiement: string | null;
};

export type HotelRecu = { nom: string; adresse: string | null; ville: string | null; telephone: string | null; email: string | null };

export const MOYENS_LABEL: Record<string, string> = {
  especes: "Espèces",
  wave: "Wave",
  orange_money: "Orange Money",
  mtn_money: "MTN Money",
  moov_money: "Moov Money",
  carte: "Carte bancaire",
  virement: "Virement",
  mtn_momo: "MTN MoMo",
};

const echapper = (v: string | null | undefined) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const montant = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
const jour = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

export function construireRecuHtml(
  f: FactureRecu,
  charges: { label: string; montant: number }[],
  hotel: HotelRecu,
  T: (t: string) => string,
  lang: string,
): string {
  const isLibre = f.source === "libre";
  const isMensuel = f.modeFacturation === "mensuel";
  const isHeure = f.modeFacturation === "heure";
  // Même approximation « jours / 30 » que le site.
  const nbMois = isMensuel
    ? Math.max(1, Math.ceil((new Date(f.date_depart).getTime() - new Date(f.date_arrivee).getTime()) / 86400000 / 30))
    : 0;
  const tarifUnitaire = isMensuel
    ? nbMois > 0 ? Math.round(f.montant_total / nbMois) : f.montant_total
    : isHeure
      ? f.dureeHeures > 0 ? Math.round(f.montant_total / f.dureeHeures) : f.montant_total
      : f.tarifNuit > 0 ? f.tarifNuit : f.nb_nuits > 0 ? Math.round(f.montant_total / f.nb_nuits) : f.montant_total;
  const sousTotal = isMensuel || isHeure ? f.montant_total : tarifUnitaire * f.nb_nuits;
  const chargesTotal = charges.reduce((s, c) => s + c.montant, 0);
  const grandTotal = f.montant_total + chargesTotal;
  const dash = "- - - - - - - - - - - - - - - - - - - - - - - - -";
  const nomHotel = echapper(hotel.nom);

  return `<!DOCTYPE html><html lang="${lang}"><head>
    <meta charset="UTF-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1"/>
    <title>${T("Reçu")} ${echapper(f.facNumero)}</title>
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Courier+Prime:wght@400;700&display=swap');
      * { margin:0; padding:0; box-sizing:border-box; }
      body { font-family: 'Courier Prime', 'Courier New', monospace; background:#fff; color:#111; padding:28px 32px; max-width:420px; margin:auto; font-size:13px; line-height:1.6; }
      .center { text-align:center; } .bold { font-weight:bold; } .big { font-size:18px; } .xl { font-size:22px; }
      .small { font-size:11px; color:#666; } .gold { color:#b8860b; }
      .dash { color:#ccc; letter-spacing:1px; font-size:11px; margin:8px 0; }
      .row { display:flex; justify-content:space-between; margin:3px 0; }
      .label { color:#555; }
      .section-title { font-size:10px; text-transform:uppercase; letter-spacing:2px; color:#999; margin:12px 0 6px; }
      table { width:100%; border-collapse:collapse; margin:8px 0; }
      table th { font-size:10px; text-transform:uppercase; letter-spacing:1px; color:#999; text-align:left; border-bottom:1px dashed #ccc; padding-bottom:4px; }
      table th:last-child { text-align:right; }
      table td { padding:4px 0; font-size:13px; vertical-align:top; }
      table td:last-child { text-align:right; white-space:nowrap; }
      .total-box { border:1px solid #111; padding:10px 12px; margin-top:12px; }
      .total-main { font-size:20px; font-weight:bold; display:flex; justify-content:space-between; }
      .badge { display:inline-block; border:1px solid #111; padding:2px 10px; font-size:11px; letter-spacing:1px; text-transform:uppercase; }
      .stamp-area { border:2px solid #ccc; border-radius:4px; height:60px; margin:16px 0; display:flex; align-items:center; justify-content:center; color:#ccc; font-size:11px; letter-spacing:2px; }
      .footer { text-align:center; font-size:10px; color:#aaa; margin-top:16px; }
      @page { margin: 0.5cm; }
    </style>
  </head><body>
    <div class="center" style="margin-bottom:16px;">
      <div class="xl bold" style="letter-spacing:3px;">${nomHotel.toUpperCase()}</div>
      ${hotel.adresse ? `<div class="small">${echapper(hotel.adresse)}${hotel.ville ? `, ${echapper(hotel.ville)}` : ""}</div>` : ""}
      ${hotel.telephone ? `<div class="small">${T("Tél")} : ${echapper(hotel.telephone)}</div>` : ""}
      ${hotel.email ? `<div class="small">${echapper(hotel.email)}</div>` : ""}
    </div>
    <div class="dash center">${dash}</div>
    <div class="center" style="margin: 10px 0;">
      <div class="big bold" style="letter-spacing:2px;">${isLibre ? T("REÇU") : T("REÇU DE SÉJOUR")}</div>
      <div class="bold gold" style="font-size:15px;margin-top:4px;">${echapper(f.facNumero)}</div>
      <div class="small">${T("Émis le")} ${jour(f.created_at)}</div>
      <div style="margin-top:6px;"><span class="badge">${T(f.statutLibelle).toUpperCase()}</span></div>
    </div>
    <div class="dash center">${dash}</div>
    <div class="section-title">${T("Facturé à")}</div>
    <div class="row"><span class="bold">${echapper(f.clientNom).toUpperCase()}</span></div>
    ${f.clientTel ? `<div class="row"><span class="label">${T("Tél")}</span><span>${echapper(f.clientTel)}</span></div>` : ""}
    ${f.clientEmail ? `<div class="row"><span class="label">${T("Email")}</span><span>${echapper(f.clientEmail)}</span></div>` : ""}
    <div class="dash center" style="margin-top:10px;">${dash}</div>
    <div class="section-title">${T("Détail des prestations")}</div>
    ${isLibre ? `<div class="row"><span class="label">${T("Prestation")}</span><span class="bold">${echapper(f.chambreInfo)}</span></div>` : `
    <div class="row"><span class="label">${T("Hébergement")}</span><span class="bold">${echapper(f.chambreInfo)}</span></div>
    ${f.chambreType ? `<div class="row"><span class="label">${T("Type")}</span><span style="text-transform:capitalize;">${echapper(f.chambreType)}</span></div>` : ""}
    <div class="row"><span class="label">${T("Arrivée")}</span><span>${jour(f.date_arrivee)}</span></div>
    ${isHeure ? "" : `<div class="row"><span class="label">${T("Départ")}</span><span>${jour(f.date_depart)}</span></div>`}
    <div class="row"><span class="label">${T("Durée")}</span><span>${isMensuel ? `${nbMois} ${T("mois")}` : isHeure ? `${f.dureeHeures} h` : `${f.nb_nuits} ${T("nuit")}${f.nb_nuits > 1 ? "s" : ""}`}</span></div>`}
    <table style="margin-top:12px;">
      <thead><tr>
        <th style="width:50%">${T("Désignation")}</th>
        <th style="text-align:center;">${T("Qté")}</th>
        <th>${T("P.U. (FCFA)")}</th>
        <th>${T("Montant")}</th>
      </tr></thead>
      <tbody>
        <tr>
          <td>${isLibre ? echapper(f.chambreInfo) : isMensuel ? T("Hébergement (mensuel)") : isHeure ? T("Hébergement (à l'heure)") : T("Hébergement / nuit")}</td>
          <td style="text-align:center;">${isLibre ? 1 : isMensuel ? nbMois : isHeure ? f.dureeHeures : f.nb_nuits}</td>
          <td style="text-align:right;">${montant(tarifUnitaire)}</td>
          <td>${montant(sousTotal)}</td>
        </tr>
        ${charges.map((c) => `<tr><td>${echapper(c.label)}</td><td style="text-align:center;">1</td><td style="text-align:right;">${montant(c.montant)}</td><td>${montant(c.montant)}</td></tr>`).join("")}
      </tbody>
    </table>
    <div class="total-box">
      <div class="row"><span class="label">${T("Sous-total")}</span><span>${montant(sousTotal)} FCFA</span></div>
      ${chargesTotal > 0 ? `<div class="row"><span class="label">${T("Charges")}</span><span>${montant(chargesTotal)} FCFA</span></div>` : ""}
      <div class="row"><span class="label">${T("Taxes & frais")}</span><span>0 FCFA</span></div>
      <div style="border-top:1px solid #111;margin:8px 0;"></div>
      <div class="total-main"><span>${T("TOTAL")}</span><span>${montant(grandTotal)} FCFA</span></div>
    </div>
    <div class="section-title" style="margin-top:14px;">${T("Mode de règlement")}</div>
    <div class="row"><span class="label">${T("Paiement")}</span><span>${f.moyen_paiement ? T("Réglé") : T("À l'arrivée")}</span></div>
    <div class="row"><span class="label">${T("Méthode")}</span><span>${f.moyen_paiement ? T(MOYENS_LABEL[f.moyen_paiement] ?? f.moyen_paiement) : T("Non renseigné")}</span></div>
    <div class="stamp-area">${T("CACHET & SIGNATURE")}</div>
    <div class="dash center">${dash}</div>
    <div class="footer">
      ${T("Merci pour votre confiance !")}<br/>
      ${T("Conservez ce reçu comme justificatif.")}<br/>
      <span style="letter-spacing:2px;">— ${nomHotel} —</span><br/>
      <span style="color:#ddd;">${T("Généré par OTELIX")}</span>
    </div>
  </body></html>`;
}
