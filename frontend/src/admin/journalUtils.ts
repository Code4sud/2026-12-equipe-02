export type EventRow = {
  id: number;
  stamp: string;
  actor: string;
  store: string;
  role: string;
  event: string;
  result: string;
  severity: string;
  details: unknown;
};
export async function download(rows: EventRow[], format: string) {
  const head = [
    "ID",
    "Date",
    "Utilisateur",
    "Magasin",
    "Rôle",
    "Action",
    "Résultat",
    "Gravité",
  ];
  const body = rows.map((e) =>
    [
      String(e.id),
      new Date(e.stamp).toLocaleString("fr-FR"),
      e.actor,
      e.store,
      e.role,
      e.event,
      e.result,
      e.severity,
    ].map((s) => s || "—"),
  );
  if (format === "PDF") {
    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const doc = new jsPDF({ orientation: "landscape" });
    doc.text("STOCK-IA · Journal d’activité", 14, 14);
    autoTable(doc, { head: [head], body, startY: 20, styles: { fontSize: 8 } });
    doc.save("journal-stock-ia.pdf");
  } else {
    const csv = [head, ...body]
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              (/^[\s]*[=+@-]/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "journal-stock-ia.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
