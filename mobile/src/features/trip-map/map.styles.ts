import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  // ==========================================
  // MAIN CONTAINER
  // ==========================================

  container: {
    flex: 1,
    backgroundColor: "#E2E8F0",
  },

  map: {
    flex: 1,
    width: "100%",
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#FFFFFF",
  },

  loadingText: {
    marginTop: 14,
    color: "#475569",
    fontSize: 15,
    fontWeight: "600",
  },

  errorText: {
    color: "#DC2626",
    fontSize: 16,
    marginBottom: 16,
    textAlign: "center",
  },

  // ==========================================
  // NAVIGATION BANNER
  // ==========================================

  turnCard: {
    position: "absolute",
    top: 8,
    left: 12,
    right: 12,
    minHeight: 94,
    backgroundColor: "#00684E",
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
    elevation: 8,
    zIndex: 10,
  },

  turnArrow: {
    color: "#FFFFFF",
    fontSize: 38,
    fontWeight: "800",
    minWidth: 38,
    textAlign: "center",
  },

  turnDistance: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "900",
  },

  turnInstruction: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 3,
  },

  // ==========================================
  // ACTION BUTTONS
  // ==========================================

  actionRow: {
    position: "absolute",
    top: 112,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    zIndex: 12,
  },

  exitButton: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 25,
    elevation: 6,
  },

  exitText: {
    color: "#0F172A",
    fontWeight: "800",
    fontSize: 14,
  },

  groupButton: {
    backgroundColor: "#00684E",
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 25,
    elevation: 6,
  },

  membersButton: {
    backgroundColor: "#1D4ED8",
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 25,
    elevation: 6,
  },

  whiteText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },

  greenButton: {
    backgroundColor: "#00684E",
    borderRadius: 25,
    minHeight: 48,
    paddingHorizontal: 15,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },

  // ==========================================
  // MAP MARKERS
  // ==========================================

  memberMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderColor: "#FFFFFF",
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },

  myMarker: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#2563EB",
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
  },

  myArrow: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "900",
  },

  // ==========================================
  // MEMBERS PANEL
  // ==========================================

  membersPanel: {
    position: "absolute",
    top: 165,
    left: 12,
    right: 12,
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 20,
    elevation: 10,
    zIndex: 15,
  },

  membersTitle: {
    color: "#0F172A",
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 12,
  },

  roleCard: {
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },

  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 8,
  },

  memberName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },

  leaderBadge: {
    color: "#7C3AED",
    fontSize: 10,
    fontWeight: "900",
    marginTop: 4,
  },

  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },

  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },

  statusText: {
    color: "#475569",
    fontSize: 11,
    fontWeight: "600",
  },

  // ==========================================
  // GEOFENCE CONTROLS
  // ==========================================

  fenceText: {
    color: "#6D28D9",
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 12,
  },

  fenceButton: {
    backgroundColor: "#6D28D9",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
  },

  radiusAdjuster: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5F3FF",
    padding: 7,
    marginTop: 10,
    borderRadius: 30,
  },

  radiusButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EDE9FE",
    alignItems: "center",
    justifyContent: "center",
  },

  radiusSymbol: {
    fontSize: 24,
    fontWeight: "800",
    color: "#6D28D9",
  },

  radiusValueBox: {
    minWidth: 105,
    alignItems: "center",
    justifyContent: "center",
  },

  radiusText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#334155",
  },

  outsideCard: {
    padding: 12,
    backgroundColor: "#FEF3C7",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FACC15",
    marginBottom: 12,
  },

  // ==========================================
  // GEOFENCE NOTIFICATIONS
  // ==========================================

  toast: {
    position: "absolute",
    top: 165,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    elevation: 15,
    zIndex: 25,
  },

  toastIcon: {
    fontSize: 24,
    fontWeight: "900",
  },

  toastMessage: {
    flex: 1,
    fontWeight: "700",
    fontSize: 14,
  },

  closeText: {
    fontSize: 24,
    color: "#475569",
    fontWeight: "700",
  },

  // ==========================================
  // BOTTOM TRAVEL PANEL
  // ==========================================

  bottomPanel: {
    position: "absolute",
    left: 14,
    right: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    elevation: 10,
    zIndex: 10,
  },

  speed: {
    color: "#00684E",
    fontWeight: "900",
    fontSize: 23,
  },

  connectionText: {
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },

  eta: {
    color: "#00684E",
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },
});