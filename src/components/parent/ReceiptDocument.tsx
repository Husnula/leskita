import React from "react";
import { Page, Text, View, Document, StyleSheet } from "@react-pdf/renderer";

export type ReceiptProps = {
  receiptNo: string;
  paidAt: string;
  amount: number;
  method: string;
  studentName: string;
  studentLabel?: string;
  parentName: string;
  workspaceName: string;
  teacherName: string;
  periodLabel: string;
  description: string;
  accessCode?: string | null;
};

const GREEN = "#16a34a";

const styles = StyleSheet.create({
  page: { padding: 24, fontFamily: "Helvetica", fontSize: 10, color: "#0f172a" },
  frame: { border: `1.5px solid ${GREEN}`, borderRadius: 8, padding: 20, height: "100%" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", borderBottom: `1.5px solid ${GREEN}`, paddingBottom: 10, marginBottom: 14 },
  brand: { fontSize: 9, color: "#64748b", letterSpacing: 1.2, textTransform: "uppercase" },
  workspace: { fontSize: 16, fontWeight: "bold", color: "#0f172a", marginTop: 2 },
  title: { fontSize: 13, fontWeight: "bold", color: GREEN, marginTop: 6 },
  metaLabel: { fontSize: 8, color: "#94a3b8", textAlign: "right" },
  metaValue: { fontSize: 10, fontWeight: "bold", textAlign: "right", marginBottom: 5 },
  row: { flexDirection: "row", marginBottom: 10 },
  label: { width: 110, fontSize: 9, color: "#64748b" },
  value: { flex: 1, fontSize: 10.5, fontWeight: "bold" },
  table: { marginTop: 12, borderTop: "1px solid #e2e8f0" },
  tableHead: { flexDirection: "row", backgroundColor: "#f0fdf4", paddingVertical: 6, paddingHorizontal: 8 },
  tableRow: { flexDirection: "row", borderBottom: "1px solid #e2e8f0", paddingVertical: 8, paddingHorizontal: 8 },
  colDesc: { flex: 1 },
  colAmount: { width: 110, textAlign: "right" },
  th: { fontSize: 8.5, color: "#64748b", fontWeight: "bold", textTransform: "uppercase" },
  td: { fontSize: 10 },
  total: { marginTop: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f0fdf4", borderRadius: 6, paddingVertical: 10, paddingHorizontal: 12 },
  totalLabel: { fontSize: 11, fontWeight: "bold", color: "#166534" },
  totalValue: { fontSize: 18, fontWeight: "bold", color: GREEN },
  footer: { position: "absolute", bottom: 24, left: 44, right: 44 },
  signRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  signBlock: { alignItems: "center", width: 160 },
  signName: { fontSize: 10, fontWeight: "bold", marginTop: 28, borderTop: "1px solid #94a3b8", paddingTop: 4, width: "100%", textAlign: "center" },
  note: { fontSize: 7.5, color: "#94a3b8", textAlign: "center", marginTop: 14 },
  watermark: { position: "absolute", top: "38%", left: 0, right: 0, textAlign: "center", fontSize: 86, fontWeight: "bold", color: GREEN, opacity: 0.09, transform: "rotate(-24deg)" },
});

export function ReceiptDocument({
  receiptNo,
  paidAt,
  amount,
  method,
  studentName,
  studentLabel,
  parentName,
  workspaceName,
  teacherName,
  periodLabel,
  description,
  accessCode,
}: ReceiptProps) {
  const money = (value: number) => "Rp " + Math.round(value).toLocaleString("id-ID");
  const dateLabel = new Date(paidAt).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });

  return (
    <Document>
      <Page size="A5" style={styles.page}>
        <View style={styles.frame}>
          <Text style={styles.watermark} fixed>LUNAS</Text>

          <View style={styles.header}>
            <View>
              <Text style={styles.brand}>Kwitansi Resmi</Text>
              <Text style={styles.workspace}>{workspaceName || "LesKita"}</Text>
              <Text style={styles.title}>KWITANSI PEMBAYARAN</Text>
            </View>
            <View>
              <Text style={styles.metaLabel}>Nomor</Text>
              <Text style={styles.metaValue}>{receiptNo}</Text>
              <Text style={styles.metaLabel}>Tanggal</Text>
              <Text style={styles.metaValue}>{dateLabel}</Text>
            </View>
          </View>

          <View style={styles.row}>
            <Text style={styles.label}>Telah diterima dari</Text>
            <Text style={styles.value}>{parentName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Untuk siswa</Text>
            <Text style={styles.value}>
              {studentName}{studentLabel ? ` (${studentLabel})` : ""}
              {accessCode ? `  ·  ${accessCode}` : ""}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Pembayaran</Text>
            <Text style={styles.value}>{description}</Text>
          </View>

          <View style={styles.table}>
            <View style={styles.tableHead}>
              <Text style={[styles.th, styles.colDesc]}>Keterangan</Text>
              <Text style={[styles.th, styles.colAmount]}>Jumlah</Text>
            </View>
            <View style={styles.tableRow}>
              <View style={styles.colDesc}>
                <Text style={styles.td}>{description}</Text>
                <Text style={{ fontSize: 8.5, color: "#64748b", marginTop: 2 }}>Periode {periodLabel} · {method}</Text>
              </View>
              <Text style={[styles.td, styles.colAmount]}>{money(amount)}</Text>
            </View>
          </View>

          <View style={styles.total}>
            <Text style={styles.totalLabel}>TOTAL DIBAYAR</Text>
            <Text style={styles.totalValue}>{money(amount)}</Text>
          </View>

          <View style={styles.footer}>
            <View style={styles.signRow}>
              <View style={styles.signBlock}>
                <Text style={{ fontSize: 9, color: "#64748b" }}>Penerima</Text>
                <Text style={styles.signName}>{teacherName || workspaceName || "Guru"}</Text>
              </View>
            </View>
            <Text style={styles.note}>
              Kwitansi ini diterbitkan otomatis oleh LesKita setelah pembayaran diverifikasi guru.
            </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
