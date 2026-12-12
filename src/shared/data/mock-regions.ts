export const MOCK_REGIONS = [
  {
    id: "kota-bandung",
    name: "Kota Bandung",
    districts: [
      { id: "coblong", name: "Coblong" },
      { id: "cicendo", name: "Cicendo" },
      { id: "bandung-wetan", name: "Bandung Wetan" },
      { id: "cibeunying-kaler", name: "Cibeunying Kaler" },
    ],
  },
  {
    id: "kab-bandung",
    name: "Kabupaten Bandung",
    districts: [
      { id: "bojongsoang", name: "Bojongsoang" },
      { id: "dayeuhkolot", name: "Dayeuhkolot" },
      { id: "soreang", name: "Soreang" },
      { id: "majalaya", name: "Majalaya" },
    ],
  },
  {
    id: "kab-bandung-barat",
    name: "Kabupaten Bandung Barat",
    districts: [
      { id: "lembang", name: "Lembang" },
      { id: "padalarang", name: "Padalarang" },
      { id: "cimahi-utara-kbb", name: "Parongpong" },
    ],
  },
  {
    id: "kota-cimahi",
    name: "Kota Cimahi",
    districts: [
      { id: "cimahi-utara", name: "Cimahi Utara" },
      { id: "cimahi-tengah", name: "Cimahi Tengah" },
      { id: "cimahi-selatan", name: "Cimahi Selatan" },
    ],
  },
] as const;
