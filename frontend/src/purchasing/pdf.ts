import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { euro } from "../api";
import { count, date, total, type Doc } from "./documents";
import { states, type State } from "../flow";
const money = (n: number) => euro(n).replace(/[\u202f\xa0]/g, " ");
export function buildDoc(d: Doc) {
  const pdf = new jsPDF({ format: "a4" }),
    order = d.kind === "order",
    timeline = d.timeline || [],
    q = d.lines[0].quote;
  const done = (state: State) => timeline.some((e) => e.state === state);
  const title = order
    ? "Récapitulatif de commande"
    : done("received")
      ? "Récapitulatif de réception"
      : done("shipped")
        ? "Récapitulatif d’expédition"
        : done("accepted") && !done("cancelled")
          ? "Bon de transfert validé"
          : done("rejected")
            ? "Demande refusée"
            : "Demande de transfert";
  const id = (d.status ? "" : "B") + d.id;
  const margin = { left: 13, right: 13, top: 40, bottom: 20 };
  const styles = { fontSize: 9, cellPadding: 2.4, textColor: "#152944" };
  const headStyles = { textColor: "#ffffff", fillColor: "#106862" };
  const end = () =>
    (pdf as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY + 5;
  const pairs = (body: string[][], startY: number) =>
    autoTable(pdf, {
      startY,
      margin,
      styles,
      body,
      theme: "plain",
      pageBreak: "avoid",
      columnStyles: {
        0: { cellWidth: 46, fontStyle: "bold", textColor: "#106862" },
      },
      alternateRowStyles: { fillColor: "#eff5f8" },
    });
  pairs(
    [
      [order ? "Fournisseur" : "Donneur", d.partner],
      [order ? "Destination" : "Demandeur", d.store],
      ["Responsable", d.owner],
      ...(order
        ? []
        : [
            ["Priorité", d.info.priority || "Normale"],
            ["Date souhaitée", d.info.desired || "—"],
            ["Motif", d.info.reason || "—"],
          ]),
    ],
    40,
  );
  autoTable(pdf, {
    startY: end(),
    margin,
    styles,
    headStyles,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    head: [
      order
        ? ["Référence", "Désignation", "Qté", "PU HT", "Total HT", "Délai"]
        : ["Référence", "Désignation", "Demandé", "Validé", "Expédié", "Reçu"],
    ],
    body: d.lines.map((x) => {
      const a = x.offer,
        n = x.request.qty;
      const label = [
        x.label || "—",
        x.request.part !== x.part ? "Pour " + x.request.part : "",
        x.request.vehicle,
      ]
        .filter(Boolean)
        .join(" · ");
      return [
        x.part,
        label,
        ...(a
          ? [String(a.count), money(a.price), money(a.total), a.days + " j"]
          : [
              String(
                d.messages?.find(
                  (m) => m.kind === "confirm" && m.part === x.part,
                )?.previous ?? n,
              ),
              ...(["accepted", "shipped", "received"] as const).map((s) =>
                done(s) ? String(n) : "—",
              ),
            ]),
      ];
    }),
  });
  pairs(
    [
      [
        "Articles",
        d.lines.length +
          " réf. · " +
          d.lines.reduce((a, x) => a + count(x), 0) +
          " unités",
      ],
      ...(order
        ? [
            ["Total HT", money(total(d))],
            ["Frais", "Non communiqués"],
            ["Décision", d.review || "—"],
          ]
        : [["Transport estimé", money(q!.fee) + " · " + q!.days + " j"]]),
      ["Remarques", d.info.note || "—"],
      ...(d.messages || [])
        .filter((m) => m.kind === "confirm")
        .map((m) => [
          "Quantité confirmée",
          m.part +
            " · " +
            m.previous +
            " à " +
            m.qty +
            " · " +
            m.actor +
            " · " +
            date(m.stamp),
        ]),
      ...timeline.map((e) => [
        states[e.state],
        [date(e.stamp), e.actor, e.site, e.reason, e.phone, e.email]
          .filter(Boolean)
          .join(" · "),
      ]),
    ],
    end(),
  );
  const pages = pdf.getNumberOfPages(),
    stamp = date(new Date().toISOString());
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFillColor("#122844").rect(0, 0, 210, 25, "F");
    pdf.setFillColor("#108576").roundedRect(13, 7, 10, 10, 2, 2, "F");
    pdf
      .setTextColor("#ffffff")
      .setFont("helvetica", "bold")
      .setFontSize(15)
      .text("S", 18, 14, { align: "center" })
      .text("STOCK-IA", 26, 14)
      .text(title, 197, 14, { align: "right" });
    pdf
      .setTextColor("#122844")
      .setFontSize(10)
      .text(
        "N° " + id + " · " + date(d.stamp) + " · " + (d.status || "Brouillon"),
        13,
        33,
      );
    if (order ? d.status !== "Validée" : !d.status)
      pdf
        .setTextColor("#a43b25")
        .text("BROUILLON — NON VALIDÉ", 197, 33, { align: "right" });
    pdf.setDrawColor("#cddbe0").line(13, 280, 197, 280);
    pdf
      .setFont("helvetica", "normal")
      .setFontSize(9)
      .setTextColor("#425871")
      .text("Document interne · Hors facturation · Généré le " + stamp, 13, 287)
      .text(i + " / " + pages, 197, 287, { align: "right" });
  }
  return pdf;
}
export function download(d: Doc) {
  const clean = (s: string) => s.replace(/[^a-zA-Z0-9-]/g, "");
  buildDoc(d).save(
    [
      d.kind === "order" ? "COMMANDE" : "TRANSFERT",
      clean(d.store),
      clean(d.partner),
      (d.status ? "" : "B") + d.id,
    ].join("_") + ".pdf",
  );
}
