// Keel's own boundary receipts on Pharos Atlantic (cohort_67). `keel prove` re-reads them.
export const PINNED = [
  { label: "B control, sponsor paid", hash: "0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258", expect: "sponsor-paid" },
  { label: "C names A in payerData, refused", hash: "0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41", expect: "sender-charged-rejection" },
  { label: "A attaches value, refused", hash: "0x92ab564e639f27daab14c868949ef14f7d729255cd7683afcaec4fd200393166", expect: "sender-charged-rejection" },
  { label: "A run(0), sponsored revert", hash: "0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03", expect: "sponsored-revert" },
];
