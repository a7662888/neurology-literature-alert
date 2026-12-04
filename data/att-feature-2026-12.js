/* ATT feature updates are separate from the daily newsletter payload. */
(() => {
  const feature = window.NEURO_ALERTS_DATA?.features?.find((item) => item.id === "ad-att-2026");
  if (!feature) return;
  const articles = [
  {
    "pmid": "43075952",
    "doi": "10.1002/alz.71952",
    "titleZh": "日本單中心兩藥比較：持續治療與 ARIA 有差異，認知未證明優劣",
    "title": "Real-world comparison of lecanemab and donanemab in Alzheimer's disease",
    "citation": "Alzheimer’s & Dementia. 2026;22:e71952.",
    "theme": "真實世界",
    "articleType": "回溯世代",
    "summaryZh": "2026 年 11 月發表。240 人符合條件，219 人接受治療；兩藥人數包含少數換藥個案。",
    "keyFindings": [
      "Lecanemab 與 donanemab 的六個月治療持續率分別為 92.4% 與 78.1%；觀察到的 ARIA 比率為 11.2% 與 3.8%。",
      "校正後 MMSE 差異未達統計顯著（p=0.057）；donanemab 組 CSF p-tau181 降幅較大。"
    ],
    "clinicalMeaning": "可用來討論診間治療持續率及找出本地照護需追蹤的指標。",
    "limitations": "單中心、非隨機處方、追蹤期較短，不能把安全性或生物標記差異當作藥物優劣。",
    "pages": "摘要",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對摘要",
    "featured": true,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=3600148102&tip=sid"
  },
  {
    "pmid": "42661728",
    "doi": "10.1002/dad2.70404",
    "titleZh": "Houston 真實世界：Donanemab 調整滴定與較低 ARIA 比率相關",
    "title": "Real-world evidence for amyloid-targeted therapies: Lecanemab and donanemab",
    "citation": "Alzheimer’s & Dementia: Diagnosis, Assessment & Disease Monitoring. 2026;18:e70404.",
    "theme": "ARIA 安全",
    "articleType": "回溯世代",
    "summaryZh": "Houston 單中心同時追蹤兩藥，提供依滴定方式及 MRI 監測拆開閱讀的資料。",
    "keyFindings": [
      "Lecanemab 10/89（11.2%）、donanemab 11/83（13.3%）發現 ARIA。",
      "Donanemab 組內，調整滴定和原滴定的 ARIA 分別為 8.1% 和 28.6%（p=0.03）；兩藥合計 95.2% 的 ARIA 由監測 MRI 發現。"
    ],
    "clinicalMeaning": "紀錄 ARIA 時宜同時報告滴定方案、監測時點與有症狀／無症狀事件。",
    "limitations": "滴定方式不是隨機分配，樣本及事件數少；不應以兩藥粗比率做安全性排序。",
    "pages": "全文",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對全文",
    "featured": false,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=21100403234&tip=sid"
  },
  {
    "pmid": "42746606",
    "doi": "",
    "titleZh": "Duke 230 人：Lecanemab 的 ARIA 與停藥應分開追蹤",
    "title": "Clinical Practice Outcomes With Lecanemab for Alzheimer Disease",
    "citation": "Neurology. 2026. PMID: 42746606.",
    "theme": "ARIA 安全",
    "articleType": "回溯世代",
    "summaryZh": "Duke 單中心追蹤 230 人，平均追蹤約 396 天。",
    "keyFindings": [
      "56/230（24.3%）出現 ARIA；49/230（21%）停藥。",
      "ARIA-E 約第 10 週出現主要高峰、第 25 週見較小高峰；較嚴重事件多見於第 12 至 24 週。"
    ],
    "clinicalMeaning": "本地安全稽核不宜只報起始數月的 ARIA，停藥及後續磁振造影亦值得納入。",
    "limitations": "單中心且 APOE ε4 帶因比例約 67%，病例組成和 MRI 時點影響偵測率；不以此替代核准的監測時程。",
    "pages": "全文",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對全文",
    "featured": false,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=17952&tip=sid"
  },
  {
    "pmid": "42785333",
    "doi": "10.1016/S1474-4422(26)00284-X",
    "titleZh": "《Lancet Neurology》197 人縱向資料：血漿標記反映 lecanemab 暴露",
    "title": "Dynamic changes in plasma biomarkers of Alzheimer's disease in patients treated with lecanemab: a longitudinal cohort study",
    "citation": "The Lancet Neurology. 2026. PMID: 42785333.",
    "theme": "影像與生物標記",
    "articleType": "縱向觀察世代",
    "summaryZh": "華盛頓大學記憶中心研究以每次輸注累積暴露為軸，追蹤早期 AD 相關血漿蛋白變化。",
    "keyFindings": [
      "197 人已開始 lecanemab；未治療認知障礙對照共 1,312 人，由已開立但尚未開始者與外部研究世代合成。",
      "p-tau217 與 GFAP 往對照參考值移動；TREM2、NPTXR 的變化方向不同，並非所有標記一起恢復。"
    ],
    "clinicalMeaning": "序列血檢可用於研究藥效動力學；不能單憑血液變化決定個人繼續、停藥或換藥。",
    "limitations": "未隨機分配，且合成對照來源不同；不能確立個別臨床療效。",
    "pages": "摘要",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對摘要",
    "featured": false,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=16860&tip=sid"
  },
  {
    "pmid": "43099825",
    "doi": "10.1002/alz.71960",
    "titleZh": "深圳隊列：p-tau217 下降與 amyloid PET 變化相關",
    "title": "Longitudinal plasma p-tau217 and proteomic correlates of lecanemab pharmacodynamic response in a real-world Chinese Alzheimer's disease cohort",
    "citation": "Alzheimer’s & Dementia. 2026;22:e71960.",
    "theme": "影像與生物標記",
    "articleType": "縱向觀察世代",
    "summaryZh": "Lecanemab 治療後第 14 與 28 週，p-tau217 分別下降 14.6% 與 26.6%，降幅與 amyloid PET 變化相關。",
    "keyFindings": [
      "高反應組的 PET 下降較多，認知的組別與時間交互作用未達顯著。",
      "高反應組 ARIA 較常見是探索性結果，調整比值比 2.81（95% CI 1.03–8.09）。"
    ],
    "clinicalMeaning": "生物標記反應和認知、ARIA 應分開解讀。",
    "limitations": "觀察研究及探索性分組；不能用 p-tau217 變化當作個人 ARIA 預測工具。",
    "pages": "摘要",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對摘要",
    "featured": false,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=3600148102&tip=sid"
  },
  {
    "pmid": "42934846",
    "doi": "10.1002/alz.71936",
    "titleZh": "江蘇多中心：181 人的 lecanemab 臨床、影像與血液軌跡",
    "title": "Real-world clinical, biomarker, and imaging outcomes of lecanemab in Alzheimer's disease: a multicenter longitudinal cohort study in Jiangsu, China",
    "citation": "Alzheimer’s & Dementia. 2026;22:e71936.",
    "theme": "真實世界",
    "articleType": "多中心縱向世代",
    "summaryZh": "181 人接受 lecanemab，68 人完成 12 個月追蹤。",
    "keyFindings": [
      "13/181（7.2%）出現 ARIA，該隊列記錄為無症狀。",
      "長期生物標記與認知資料並非每位受試者都有，必須區分各項分析分母。"
    ],
    "clinicalMeaning": "本地登錄應同時記錄追蹤缺失、治療中斷原因及安全 MRI 的完成率。",
    "limitations": "單臂、沒有配對對照；有失訪及追蹤成熟度問題，不能將前後差異歸因於藥物。",
    "pages": "全文",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對全文",
    "featured": false,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=3600148102&tip=sid"
  },
  {
    "pmid": "42898005",
    "doi": "10.1111/ene.70786",
    "titleZh": "瑞典七間記憶門診：MRI 缺失可大幅改變估計治療資格",
    "title": "Real-World Patient Eligibility for Alzheimer's Disease Anti-Amyloid Therapy in Seven Swedish Memory Clinics",
    "citation": "European Journal of Neurology. 2026;33:e70786.",
    "theme": "治理與可近性",
    "articleType": "多中心資格模擬",
    "summaryZh": "2,126 位記憶門診就診者中，主分析估計約 11.5% 符合至少一種藥物的條件。",
    "keyFindings": [
      "Lecanemab 與 donanemab 的單藥估計分別為 10.6% 與 11.5%。",
      "若把缺 MRI 者皆視為不合格，至少一藥的估計降至 2.7%。"
    ],
    "clinicalMeaning": "「潛在符合」和「完成檢查確認可治療」宜分列為兩個照護指標。",
    "limitations": "屬資格情境估算，不是實際治療率；應用的是歐洲條件，不宜直接外推台灣。",
    "pages": "全文",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對全文",
    "featured": false,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=15549&tip=sid"
  },
  {
    "pmid": "42907679",
    "doi": "10.1007/s00415-026-14224-y",
    "titleZh": "37 項真實世界研究：Lecanemab 的 ARIA 須拆分影像與症狀",
    "title": "Real-world safety and efficacy of lecanemab in the treatment of Alzheimer's disease: a systematic review and meta-analysis",
    "citation": "Journal of Neurology. 2026;273:675.",
    "theme": "方法學邊界",
    "articleType": "系統性回顧／統合分析",
    "summaryZh": "搜尋至 2026 年 10 月 1 日，共納入 37 項真實世界研究。",
    "keyFindings": [
      "ARIA 合併估計約 15.1%，有症狀 ARIA 約 1.3%。",
      "研究做了可能重複隊列的敏感度分析。"
    ],
    "clinicalMeaning": "回診風險溝通時，可將影像發現和有症狀事件分開說明。",
    "limitations": "合併率受各中心選案、MRI 監測與研究異質性影響；非跨藥比較，也不是個別病人估計。",
    "pages": "摘要",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對摘要",
    "featured": false,
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=16751&tip=sid"
  },
  {
    "pmid": "43049898",
    "titleZh": "中國 13 個月世代：PET 下降未穩定對應認知改善",
    "title": "Thirteen-month real-world effectiveness and safety of lecanemab in Chinese patients with Alzheimer’s disease: integrating objective clinical outcomes and caregiver-reported experiences",
    "citation": "Journal of Neurology. 2026. PMID: 43049898.",
    "theme": "真實世界",
    "articleType": "觀察世代／配對外部對照",
    "summaryZh": "納入 122 名接受 lecanemab 者，整合認知評估、13 個月 amyloid PET、照護者評估與停藥原因。",
    "keyFindings": [
      "整體 ARIA 為 10.66%；反覆輸注的不便是最常見的停藥原因。",
      "Amyloid 減少與認知改善並無穩健關聯；類澱粉蛋白影像與認知結果不能互換。"
    ],
    "clinicalMeaning": "追蹤不應只看 PET；功能變化、照護者觀察與往返負擔同樣值得記錄。",
    "limitations": "外部對照並非隨機分配；13 個月各項檢查未必採用相同分母，不外推全數治療者。",
    "pages": "摘要",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對摘要",
    "quartileUrl": "https://www.scimagojr.com/journalsearch.php?q=16751&tip=sid"
  },
  {
    "pmid": "42644303",
    "doi": "10.1080/17582024.2026.2723524",
    "titleZh": "Donanemab 英國核准族群再分析：非 APOE ε4 同型合子仍有 ARIA 風險",
    "title": "Donanemab for early symptomatic AD in the UK-indicated population: safety and efficacy in those who are non-carriers or heterozygous for APOE ε4",
    "citation": "Neurodegenerative Disease Management. 2026. PMID: 42644303.",
    "theme": "療效幅度",
    "articleType": "隨機試驗事後次群分析",
    "summaryZh": "以 TRAILBLAZER-ALZ 第 II／III 期資料，分析英國核准條件所涵蓋的非帶因者及異型合子。",
    "keyFindings": [
      "76 週內，ARIA-E 為 donanemab 170/816（20.8%）、安慰劑 13/825（1.6%）。",
      "ARIA-H 依序為 218/816（26.7%）與 96/825（11.6%）。"
    ],
    "clinicalMeaning": "即使排除 ε4 同型合子，仍需清楚討論監測及影像異常風險。",
    "limitations": "既有試驗的事後分析，不是獨立新試驗；不可將其視為台灣核准條件或直接與新滴定方案比較。",
    "pages": "全文",
    "evidenceLevel": "同儕審查期刊",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對全文",
    "featured": false
  }
];
  const conference = [
  {
    "titleZh": "Clarity AD 五年延伸：長期資料應與外部對照設計一起讀",
    "title": "New Five-Year Lecanemab Data from Clarity AD Study",
    "citation": "Biogen／Eisai. CTAD 2026 公司公告。",
    "theme": "療效幅度",
    "articleType": "開放標籤延伸／會議資料",
    "summaryZh": "公司公告指出，351 名持續接受 lecanemab 的參與者達五年。",
    "keyFindings": [
      "五年延伸不是延續五年的隨機安慰劑比較；長期比較使用 ADNI 外部對照。",
      "較低 tau 族群的分析是特定子群，不能等同整體研究族群。"
    ],
    "clinicalMeaning": "可用於規劃長期追蹤與提出待驗證的問題。",
    "limitations": "開放延伸有留存偏差及殘餘混雜，偏差方向不定；這張卡以會議期間公司公告為來源。",
    "sourceUrl": "https://biogen.gcs-web.com/news-releases/news-release-details/new-five-year-lecanemab-data-clarity-ad-study-long-term",
    "pages": "公司公告",
    "evidenceLevel": "非期刊會議資料",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對公告"
  },
  {
    "titleZh": "LEADER 三年公布：外部對照的進展風險估計，不是三年隨機試驗",
    "title": "New Three-Year Real-World LEQEMBI Data Presented at CTAD 2026",
    "citation": "Eisai. CTAD 2026 公司公告。",
    "theme": "真實世界",
    "articleType": "觀察登錄／會議資料",
    "summaryZh": "LEADER 報告 13 個臨床中心納入 560 人；外部對照分析納入治療者 504 人、ADNI 573 人。",
    "keyFindings": [
      "對照分析中，進展至中重度的 HR 為 0.24（95% CI 0.15–0.39）。",
      "三年是報告標示的觀察期間，不代表人人治療三年；公告的平均治療暴露約 19 個月。"
    ],
    "clinicalMeaning": "提醒讀者看到「三年」先核對個別追蹤、用藥時間和比較組。",
    "limitations": "外部對照並非隨機配置，即使加權仍可能有殘餘混雜；不得當作因果估計或跨藥優劣。",
    "sourceUrl": "https://stagemedia-us.eisai.com/2026-11-18-New-Three-Year-Real-World-LEQEMBI-R-Data-Presented-at-CTAD-2026",
    "pages": "公司公告",
    "evidenceLevel": "非期刊會議資料",
    "sourceBatch": "2026-12-04",
    "verificationStatus": "已核對公告"
  }
];
  const updatedAt = "2026-12-04";
  const original = feature.articles.filter((entry) => entry.sourceBatch !== updatedAt);
  const count = original.length + articles.length + conference.length;
  Object.assign(feature, {
    updatedAt,
    subtitle: `從「能否清除 amyloid」走向「誰適合、如何追蹤、系統能否承接」：跨期整合 ${count} 張證據卡。`,
    summary: `2026-12-04 更新・新增 ${articles.length} 篇同儕審查文章和 ${conference.length} 筆 CTAD 會議資料，聚焦兩藥真實世界差異、ARIA 滴定與監測、血液標記及治療資格。`,
    evidenceNote: `本專題是跨期文獻策展，不是系統性回顧。保留原有 ${original.length} 張證據卡；本次篩選 2026-08-07 至 12-04 的新增證據，以 2025 SCImago SJR 相關領域 Q1 為優先（非 JCR），Q1 是期刊分區，不代表單篇研究的證據強度。全文、摘要及會議公司公告分別標記。觀察性研究、事後分析與外部對照不能推論兩藥優劣，也不以生物標記取代臨床終點。`,
    highlights: [
      { value: String(count), label: "跨期證據卡", note: `原有 ${original.length}＋期刊 ${articles.length}＋會議 ${conference.length}` },
      { value: "15.1% / 1.3%", label: "Lecanemab 影像／有症狀 ARIA", note: "37 項真實世界研究之任何 ARIA／有症狀合併估計，非個人風險" },
      { value: "11.5% → 2.7%", label: "瑞典七間記憶門診的資格估計", note: "主分析估計上限；若缺 MRI 者視為不合格" },
      { value: "2 筆", label: "CTAD 長期資料", note: "Clarity AD 五年延伸與 LEADER 三年外部對照" }
    ],
    takeaways: [
      { label: "Benefit", title: "尚無可靠的兩藥療效排名", body: "日本兩藥真實世界比較觀察到治療持續率及 ARIA 差異；校正後 MMSE 差異未達顯著，也不能視為等效。" },
      { label: "Safety", title: "比較 ARIA，先問怎麼做 MRI", body: "中心間比率差異大。請分開看選案、APOE ε4、滴定、MRI 監測時點、有症狀事件及停藥。" },
      { label: "Monitoring", title: "血液和 PET 反應不是認知替代終點", body: "連續 p-tau217 等變化有助研究藥效動力學，尚不足以單獨作為個人停換藥依據。" },
      { label: "Follow-up", title: "讀長期數字，先辨認外部對照", body: "CTAD 的五年延伸和三年登錄資料應和正式期刊研究分讀；不把三年觀察期間當成每人用藥三年。" }
    ],
    sections: [
      { kicker: "2026-12-04 evidence update", title: "本次更新：真實世界與長期資料，分開解讀", body: "先看期刊研究：日本兩藥比較、Houston 滴定、Duke 長期安全、血漿反應與瑞典可近性；再對照 CTAD 會議資料。原有策展保留在下方，點「本次新增」「Q1 期刊」或「會議資料」可單獨閱讀。" },
      ...feature.sections
    ],
    articles: [...articles, ...conference, ...original]
  });
})();
