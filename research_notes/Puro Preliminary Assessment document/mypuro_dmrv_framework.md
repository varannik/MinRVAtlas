# Puro.earth Preliminary Assessment framework in MyPuro and dMRV Connect

Research date: 12 December 2026. The docs.api.puro.earth guide pages show no publication or "last updated" dates. The public dMRV OpenAPI file (`https://docs.api.puro.earth/dmrv-api.json`) returned HTTP `Last-Modified: Thu, 26 Nov 2026 06:26:47 GMT`, so it is current as of late November 2026. The API docs release-notes feed (`https://docs.api.puro.earth/blog/feed.json`, 20 entries, latest "Registry Connect update, 7 October 2026") has no dMRV Connect entries, so I found no dated changelog for frameworks.

## Q1. What do the docs.api.puro.earth pages say about the Preliminary Assessment framework?

### Takeaway
dMRV Connect (Beta) names "Preliminary Assessment" as one of three framework types (Preliminary Assessment, Facility Audit, Output Audit). It is described as an initial pre-screening before the Facility Audit, available for Biochar 2025 (C03202501), Terrestrial Storage of Biomass (C06000000) and Carbonated materials (C09000000). It is not available for Biochar 2022 (C03000000) or Microalgae (M03202501). No public docs page lists the framework's checkpoints, requirements, document list, version number or templates. The contents are only available from the authenticated API.

### Cited Findings
- **Page "Frameworks | Puro.earth Connect API Documentation"** (https://docs.api.puro.earth/dmrv/frameworks, no date) says Frameworks and LCA data models are applied to monitoring periods to define which data must be collected for the audit. It gives a methodology table: Biochar 2022 `C03000000` has Facility and Output; Biochar 2025 `C03202501` has Facility, Output and Preliminary Assessment; Terrestrial Storage of Biomass `C06000000` has Facility, Output and Preliminary Assessment; Carbonated materials `C09000000` has Facility, Output and Preliminary Assessment; Microalgae Carbon Fixation and Sinking `M03202501` has Facility only. Every methodology's model is "LCA & CORC Report". The page has no version numbers, dates, checkpoints, requirements or document lists for the Preliminary Assessment. — [Frameworks](https://docs.api.puro.earth/dmrv/frameworks)
- **Page "Applying Frameworks | Puro.earth Connect API Documentation"** (https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/applying-frameworks, no date):
  - It defines a Framework as "a structured list of requirements a project must meet to demonstrate compliance with Puro.earth Methodologies".
  - It lists three framework types: Preliminary Assessment, "Initial assessment before Facility Audit"; Facility Audit, "Requirements for auditing the facility itself"; and Output Audit, "Requirements for auditing the output/production".
  - On versions: "Always use the latest version of each framework unless told otherwise by your account manager."
  - Which framework to apply by audit type: facility audit only uses the Facility Audit framework; output audit only uses the Output Audit framework; a combined audit uses both; a preliminary assessment uses the Preliminary Assessment framework.
  - Warning: "Deleting a framework instance will remove all associated requirements and evidence submissions."
  - Source: [Applying Frameworks](https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/applying-frameworks)
- **Document sharing (same page).** "Preliminary Assessments share the same Documents with Facility Audits." "Documents are mapped between the Preliminary Assessment and the Facility Audit". When both are in the same Monitoring Period, "completing it for the Preliminary Assessment automatically applies it to the Facility Audit". The page adds a caution: "Always ensure you submit the correct Framework type in your Audit Package". — [Applying Frameworks](https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/applying-frameworks)
- **Page "Overview" (workflows)** (https://docs.api.puro.earth/dmrv/guides/workflows-overview, no date):
  - "A new facility typically starts with a Preliminary Assessment." This is done by setting up a Monitoring Period with a methodology-specific Preliminary Assessment Framework.
  - "After the Preliminary Assessment is completed, the facility can move to a Combined Facility and Output Audit."
  - "the data produced in the Preliminary Assessment can be reused in the Facility Audit."
  - Source: [Workflows overview](https://docs.api.puro.earth/dmrv/guides/workflows-overview)
- **Page "Glossary"** defines Preliminary Assessment as "A pre-screening process done by Puro to review a Supplier's readiness for a Facility audit". It defines Framework as "a structured list of requirements a project must meet to demonstrate compliance", and Document as "compliance requirements that define what evidence must be submitted". "Requirement", "Checkpoint", "Audit Package", "Facility Audit" and "Output Audit" are not defined. — [Glossary](https://docs.api.puro.earth/dmrv/concepts/glossary)
- **Page "dMRV Connect (Beta)"**: "Puro.earth dMRV Connect is a machine-to-machine interface for automating audit package submission and other integrations." "All our API endpoints require you to be authenticated." Access comes through onboarding by Puro, or through a dMRV Partner sharing access in the MyPuro Portal. The production (Beta) base URL is https://api.portal.puro.earth/. The page also notes that "the documentation is actively being improved as the API beta progresses." — [dMRV Connect overview](https://docs.api.puro.earth/dmrv/overview)
- **Page "Creating Monitoring Periods"**:
  - A monitoring period "defines the timeframe your project will be audited against". Its fields are `id`, `description`, `startDate`, `endDate` and `facilityId`. There is no type field.
  - `POST /v0/monitoring-periods/{id}/duplicate` copies Frameworks, Documents, Models and their customizations to a new period.
  - Deleting a period removes its frameworks, documents, evidence requests and field values.
  - Source: [Creating Monitoring Periods](https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/creating-monitoring-periods)
- **Page "Configuring Documents & Templates"**:
  - Documents "can be mapped across frameworks and exist independently of Facilities and Monitoring Periods". They are applied to a period as Document Instances.
  - `GET /v0/documents/{id}` returns details "including guidance and templates".
  - Evidence Templates standardize CSV data collection, with numeric, text and date columns, each having an id, label, type and required flag.
  - The page names no specific document or template, and does not mention the Preliminary Assessment, an Audit Document Index or a Project Description template.
  - Source: [Configuring Documents](https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/configuring-documents)

### Inferences
- There is no monitoring-period "type". A period becomes a Preliminary Assessment period because a Preliminary Assessment framework instance is attached to it. The schema has only dates, a description and a facility, and type is chosen per audit by framework.
- dMRV Connect has no Preliminary Assessment framework for Biochar 2022. Both public PA summaries I read (below) were assessed against "Biochar, Edition 2022, Version 3", so those assessments must have run outside the dMRV Connect framework path, presumably through MyPuro or documents sent directly. The dMRV Preliminary Assessment framework may be newer and tied to the 2025-edition methodologies.
- Because PA and Facility Audit share mapped Documents within one monitoring period, a supplier can set up one period with both framework instances. Evidence completed for the PA then counts toward the Facility Audit. The audit package must still name the right framework instance.

### Gaps
- No public page lists the Preliminary Assessment framework's principles, sections, controls (checkpoints), document list, version or release date for any methodology.
- None of the docs pages carry dates.
- I did not read the "How to access dMRV Connect", "Customizing Documents and Models", "Creating Expected Fields", "Creating Evidence Requests", "Working with Batches" or "Uploading Evidence" pages in full. Their sidebar descriptions did not mention the PA.

## Q2. Is there an API endpoint or public OpenAPI spec listing framework checkpoints that names the Preliminary Assessment and its contents?

### Takeaway
There is a public OpenAPI 3.0.0 spec, "Puro.earth dMRV Connect (Beta)", at https://docs.api.puro.earth/dmrv-api.json (58 paths; Last-Modified 26 Nov 2026). It defines a requirement hierarchy: Framework → Principles → Sections → Controls → Documents → Document Instances → Evidence Requests. Its schemas hold only id, label and description, and the spec contains no "Preliminary" text, no checkpoint names and no framework IDs. The actual Preliminary Assessment contents are returned only by the authenticated endpoints (`GET /v0/frameworks`, `/v0/frameworks/{id}/principles`, `/v0/principles/{id}/sections`, `/v0/controls?sectionId=`, `/v0/documents?frameworkInstanceId=`).

### Cited Findings
- **Where the spec lives.** The OpenAPI concept page says the spec is "OpenAPI 3-compliant" and can be "viewed and downloaded from the OpenAPI Spec page" (/dmrv/openapi). That viewer page is client-rendered. The site bundle references `./static/dmrv-api.json`, and the file is served at https://docs.api.puro.earth/dmrv-api.json: HTTP 200, 271,159 bytes, `info.title` "Puro.earth dMRV Connect (Beta)", `info.version` "Beta", `Last-Modified: Thu, 26 Nov 2026 06:26:47 GMT`. Its description reads: "The dMRV Connect enables you to programmatically interact with Puro's compliance system. Use it to upload evidence and centralize all data needed to meet CDR compliance requirements." Sibling specs exist at /mypuro-api.json and /registry-api.json. — [OpenAPI concept page](https://docs.api.puro.earth/dmrv/concepts/openapi); [dmrv-api.json](https://docs.api.puro.earth/dmrv-api.json)
- **Framework catalogue endpoints in the spec:**
  - `GET /v0/frameworks` ("Returns a paginated list of frameworks") and `GET /v0/frameworks/{id}`.
  - `GET /v0/frameworks/{id}/principles`, `GET /v0/principles/{id}`, `GET /v0/principles/{id}/sections` and `GET /v0/sections/{id}`.
  - `GET /v0/controls`, filterable by `sectionId` and `monitoringPeriodId`, plus `POST /v0/controls`.
  - `GET /v0/documents`, filterable by `monitoringPeriodId`, `frameworkInstanceId` and `controlId`.
  - `POST /v0/monitoring-periods/{id}/framework-instances`, and `GET`/`DELETE /v0/framework-instances/{id}`.
  - `GET /v0/evidence-templates`.
  - Source: [dmrv-api.json](https://docs.api.puro.earth/dmrv-api.json)
- **Schemas in the spec:**
  - `Framework`, `Principle`, `Section` and `Control` each carry `{id, label, description}` plus a parent id (`frameworkId`, `principleId` or `sectionId`).
  - `CreateDocument` takes `controlIds[]`, which links documents to controls.
  - `FrameworkInstance` is `{id, frameworkId, monitoringPeriodId}`.
  - `EvidenceRequest.status` is one of `PENDING`, `READY_FOR_REVIEW`, `APPROVED` or `SKIPPED`, with `reasonSkipped`. `EvidenceRequest.type` is `STANDARD` or `BATCH`.
  - Source: [dmrv-api.json](https://docs.api.puro.earth/dmrv-api.json)
- **No PA content in the spec.** A case-insensitive search of the spec for "prelim", "checkpoint", "readiness" and "eligib" found nothing. No framework IDs or enum values name the Preliminary Assessment. — [dmrv-api.json](https://docs.api.puro.earth/dmrv-api.json)
- **What Puro returns, per the spec:**
  - `POST /v0/facilities/{id}/audit-packages` takes `subjects[]` of `{id, type: FRAMEWORK_INSTANCE | MODEL}`. "The auditor for the submitted package is selected automatically based on its subjects. All acknowledgement fields for those subjects are also set to true automatically."
  - `AuditPackage` contains `audits[]`. Each `Audit` has `type` (FRAMEWORK_INSTANCE/MODEL), `subjectId`, `status` (`APPROVED`, `REJECTED`, `IN_PROGRESS`, `INFORMATION_REQUESTED`), `auditorOrganization`, `auditors`, `label`, `monitoringPeriodId`, `createdAt` and `completedAt`.
  - `AuditReport` has `{packageId, publishedAt, publishedBy, confirmations[], files[], fields[]}`. Field types are `NUMERIC`, `EXTERNAL_PRODUCT`, `ACKNOWLEDGMENT`, `BOOLEAN`, `TEXT`, `EMAIL`, `DATE` and `POLICY_VERSION`.
  - `POST /v0/audits/{id}/export` starts an export; "Currently, only Framework Audits are supported".
  - Source: [dmrv-api.json](https://docs.api.puro.earth/dmrv-api.json)
- **Page "Submitting Audit Packages"** (no date):
  - An Audit Package "bundles all your evidence, models, and frameworks for review by Puro.earth and verification bodies". The flow is: Puro review for errors and inconsistencies, then forwarding to the appointed verification body, then auditor review and possible revision requests, then credit issuance on approval.
  - The guide lists audit statuses `IN_PROGRESS`, `APPROVED` and `REJECTED`. The spec also has `INFORMATION_REQUESTED`.
  - After the auditor approves or fails it, "the full framework or model is snapshotted and no further edits are allowed".
  - The final outcome is a "Verification Outcome Report", available from the Audits tab within the facility.
  - Suppliers get in-platform notifications in the MyPuro portal for comments and revision requests.
  - The page does not mention the Preliminary Assessment.
  - Source: [Submitting Audit Packages](https://docs.api.puro.earth/dmrv/guides/submitting-data/submitting-audit-packages)

### Inferences
- A PA through dMRV Connect most likely works like this: create a monitoring period, attach the PA framework instance, attach document instances, answer evidence requests, then submit an audit package with that `FRAMEWORK_INSTANCE` as subject. Puro would then return an `Audit` with a status and an `AuditReport`. This is inferred from the generic audit-package flow; no page describes the PA submission specifically.
- The Framework → Principle → Section → Control hierarchy is the structural equivalent of "checkpoints". A PA framework's controls could be listed for a knowledge base only with a bearer token, by walking those endpoints.

### Gaps
- I could not see the actual PA framework labels, principle/section/control names or document labels, because they need an authenticated bearer token. I did not call the production API.
- The spec has no example payloads that name frameworks.
- It is unclear whether the PA outcome comes back as an `AuditReport` or as the separate "Preliminary Assessment Report" described in the public summaries.

## Q3. What do MyPuro and puro.earth pages say about starting a Preliminary Assessment, the documents uploaded, and the outcome?

### Takeaway
Puro's public pages describe the PA as an optional, pre-operational expert review against the Puro Standard. It can be requested at any time during Audit Preparation. A pass can get the facility listed as a "Future Facility". The supplier receives a public "Preliminary Assessment Public Summary" (PDF, published on the MyPuro/registry listing) and a confidential "extended Preliminary Assessment Report". The public summaries carry the actual criteria list: 8 criteria and about 34 sub-criteria for Biochar 2022 v3, each graded "Required to be passed", "Required to be assessed" or "Not required". I found no public MyPuro help centre or user guide.

### Cited Findings
- **Page "Preliminary assessment for new projects - Puro.earth"** (https://puro.earth/products/preliminary-assessment/; https://puro.earth/preliminary-assessment shows the same content; no date; footer © 2026):
  - "Our experts evaluate whether your project meets certification requirements for the industry-leading Puro Standard", with "tailored feedback".
  - It is aimed at "pre-operational suppliers in the project development phase" and "aspiring Puro.earth suppliers who are ready to meet our minimum requirements".
  - Listed benefits: eligibility assurance, market readiness (a roadmap for a future facility), risk mitigation, and investor visibility through listing in Puro.earth facility listings.
  - The only call to action is "Fill in the form for demos and further information".
  - There are no criteria, documents, fees, timeline or downloads.
  - Source: [Preliminary Assessment product page](https://puro.earth/products/preliminary-assessment/)
- **Page "Carbon credit certification for suppliers - Puro.earth"** (no date):
  - The PA is "A comprehensive evaluation with eligibility criteria and certification standards". It is optional and can be requested "At any time during the Audit Preparation".
  - Puro reviews the submitted project documents, checks the facility against the established criteria, and recommends next steps for audit preparation.
  - On success the supplier can be listed as a Future Facility on Puro's website.
  - Journey order: Initial Qualification (questionnaire at connect.puro.earth/newsupplieroutreach) → Platform Agreement + KYC, which grants MyPuro access → Facility Registration in MyPuro, which gives a registry ID → Audit Preparation (Audit Package) → PA (optional) → Third-Party Facility Audit by a VVB → Output Audits "at least annually" and CORC issuance.
  - The page gives no PA fee or timeline.
  - Source: [Certify your carbon removal](https://puro.earth/certify-your-carbon-removal)
- **Page "MyPuro: the certification portal for suppliers - Puro.earth"** (no date): MyPuro is "a supplier-first platform built for speed, clarity, and scale", with digitized methodologies, easier documentation uploads, guided certification and an "Audit Booking Calendar". The page has no PA workflow and links to no help centre or user guide. The login is https://my.puro.earth/web/login/ (login-only). — [MyPuro product page](https://puro.earth/products/mypuro/)
- **Public summary 1.** "Preliminary Assessment Public Summary" PDF at https://my.puro.earth/website/listing/audit_pdf/181 (6 pages, landscape A4; PDF metadata created 17 Oct 2025; read in full via text extraction):
  - Header: "Applicable Methodology — Biochar, Edition 2022, V3".
  - Intro: the summary "contains general information about the CO2 Removal Supplier and its project, as evaluated at the time of the Preliminary Assessment (PA). It also includes a Non-Technical Project Summary and a Criteria Assessment Report detailing: i) key criteria assessed and their associated outcomes, ii) Puro's comments, and iii) evidence provided by the CO2 Removal Supplier." Also: "The supplier has also received an extended Preliminary Assessment Report. This confidential document offers in-depth insights, including specific remarks and actionable recommendations to guide the supplier's progression through the certification journey."
  - Sections: 1. Supplier and Project Information (company, Business ID, KYC status, methodology, Production Facility name/ID/registration date/location, host country, other-registry registration, and PA details: date of assessment 10/10/2025, status "Final", conclusion "Passed"); 2. Non-Technical Project Summary ("Filled by the Supplier. Between 150-200 words"); 3. Criteria Assessment Report (Table 1, "Criteria and sub-criteria assessment by Puro based on the documents submitted", with columns ID, Criteria/Sub-criteria, Outcome, Comment, Evidence reviewed, Requirement for listing, Purpose of criteria).
  - Source: [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181)
- **Grading rules in the same PDF.** "Required to be passed: These correspond to the core criteria related to the eligibility of a Production Facility. Suppliers must meet these criteria, as they may otherwise be impossible or costly to change at a later stage of the certification journey." "Required to be assessed: These criteria are important for evaluation but do not necessarily determine pass or fail at this stage". "Not required: These criteria are optional at this stage." "For a facility to be considered eligible for listing, all the sub-criteria that condition eligibility must be met (i.e. passed or assessed). If one of those sub-criteria is not met, the facility in its current state of development is not eligible for listing." Each sub-criterion also has a "Purpose of criteria" of either "Technical eligibility" or "Maturity & Quality". — [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181)
- **Disclaimer in the same PDF.** "The CO2 Removal Supplier must undergo a third-party audit before issuing CO2 Removal Credits (CORCs). Passing the preliminary assessment does not guarantee a success in the third-party audit." It also has an "Important Notice Regarding Biochar Methodology Update": this PA was conducted against Edition 2022 but "to some extent, reflected some important changes in the updated Biochar Methodology – Edition 2025". — [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181)
- **Criteria list, Biochar 2022 v3.** Each sub-criterion is followed by its requirement-for-listing / purpose, taken from summary 181. Pairing the evidence and requirement columns with sub-criteria comes from extracted PDF text, so the column alignment is approximate. Source: [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181)
  - c1 Planned biomass feedstock(s) is(are) eligible ("Passed if required sub-criteria are met")
    - c1.1 Biomass feedstocks identified and compatible with EBC positive list (required to be passed / technical)
    - c1.2 Feedstock sustainability and chain-of-custody can be demonstrated, if applicable (passed / technical)
    - c1.3 Bioenergy leakage minimal (assessed / technical)
    - c1.4 Land use change minimal (assessed / technical)
    - c1.5 Sourcing of biomass secured, e.g. LOIs or contracts (not required / maturity)
  - c2 Planned biochar production equipment is technically sound
    - c2.1 Several options of reactor design identified (passed / technical)
    - c2.2 Reactor design decided, contracted, or purchased (assessed / maturity)
    - c2.3 Reactor design vetted re H/C ratio below 0.7 (passed / technical)
    - c2.4 Reactor design vetted re risk of CH4 emissions (passed / technical)
    - c2.5 Reactor design vetted re air pollutant emissions in line with local regulation (passed / technical)
    - c2.6 Facility design vetted re disposal of waste streams incl. liquid streams (passed / technical)
    - c2.7 Co-producing bioenergy for internal use (assessed / maturity)
    - c2.8 Co-producing bioenergy for external use (assessed / maturity)
  - c3 Biochar planned end-use(s) eligible
    - c3.1 End-uses eligible (passed / technical)
    - c3.2 End-use plans tangible (assessed / maturity)
    - c3.3 Biochar environmental quality thresholds known for the end-uses (assessed / maturity)
  - c4 Additionality is demonstrated
    - c4.1 Carbon storage additionality to baseline (passed / technical)
    - c4.2 Financial additionality (passed / technical)
    - c4.3 Regulatory additionality (passed / technical)
    - c4.4 Production equipment newly built (assessed / maturity)
  - c5 Facility has monitoring, reporting, and LCA capabilities or tangible plans
    - c5.1 Protocol for biomass and biochar record keeping (assessed)
    - c5.2 Protocol for dry mass determination of biochar (assessed)
    - c5.3 Protocol for biochar sampling and laboratory analysis, for permanence and environmental quality (assessed)
    - c5.4 Monitoring and reporting plan of facility emissions (assessed)
    - c5.5 LCA model specific to the facility's operation (not required)
  - c6 Facility has likely co-benefits and positive SDG impacts
    - c6.1 Facility-specific co-benefits identified (assessed)
    - c6.2 SDG targets or indicators identified (assessed)
  - c7 Facility team has access to relevant knowledge and skills
    - c7.1 to c7.4: biomass sourcing, handling and processing; thermochemical processes; biochar use; monitoring and carbon accounting (all not required / maturity)
  - c8 Environmental and social safeguards
    - c8.1 Stakeholder consultations planned or conducted (assessed)
    - c8.2 Regulation applicable to the facility identified (assessed)
    - c8.3 Procedures to acquire relevant permits identified, started, or completed (assessed)
- **Evidence reviewed in summary 181** (supplier file names show which documents a PA uses): Project Description v1.0.docx; Biomass Types and Origins List – BCH; Feedstock Sourcing Strategy; Baseline and Additionality Questionnaire v1.9.docx; Treatment of residue in baseline scenario; Reactor Information; Process Description; Production Equipment Questionnaire; Statement on Biochar End Use; Financial Model.xlsx; Site Layout; Biochar Testing Protocol; Comprehensive MRV Plan; "… Puro Facility Audit LCA_June_2025" (for c5.5); SDG Reporting v1.1; Team Bios and Technical Descriptions; Puro Stakeholder Engagement Report; Environmental Evaluation Report; a state environmental permit. — [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181)
- **Public summary 2.** The PDF at https://registry.api.puro.earth/website/listing/audit_pdf/126 is also "Biochar, Edition 2022, Version 3". It shows assessment date 2025-01-20, status "Completed", conclusion "Passed". It uses the same c1–c8 criteria and sub-criteria structure and the same three requirement levels, and adds "as specified in Table 1". Its evidence column is headed "Evidence Received", and its file names include "Biomass types and origins list_v1.xlsx", "Additionality Questions_vSigned.pdf", "MRV Plans", "IBI Biochar Report" and "Facility Details and Drawings.pdf". — [PA Public Summary 126](https://registry.api.puro.earth/website/listing/audit_pdf/126)

### Inferences
- What Puro returns from a PA:
  1. A conclusion (Passed or not) with a status (Final/Completed) and a date.
  2. A per-sub-criterion outcome (Passed/Assessed) with Puro comments.
  3. A confidential extended PA Report with remarks and actionable recommendations, which functions as the gap list.
  4. A public summary PDF.
  5. If passed, eligibility for a "Future Facility" listing.
- The c1–c8 list is methodology-specific (biochar: EBC positive list, H/C below 0.7, reactor). PAs for Terrestrial Storage of Biomass or Carbonated materials would have their own criteria. I did not see those.
- The PA is clearly done against a facility already registered in MyPuro (both summaries show a facility registration date and a Production Facility ID) and after KYC.

### Gaps
- I found no public MyPuro help centre, knowledge base or user guide describing how to start a PA in the portal. my.puro.earth is login-only.
- I found no public PA fee, timeline or validity period.
- I did not read any public summary for a Biochar 2025, Terrestrial Storage of Biomass or Carbonated materials PA.
- I did not read the "Supplier Communications Guidelines" PDF (https://7518557.fs1.hubspotusercontent-na1.net/hubfs/7518557/Supplier%20Documents/Puro.earth%20Supplier%20Comms%20Guidelines.pdf). It appeared in search results with snippets about limits on what PA-passed suppliers may claim, but those claims are unverified here.
- I did not read the press releases from suppliers who passed (EP Carbon / Carbon Yards; Econew).
- "Puro Standard General Rules v4.4" (Approved 07 May 2026, https://7518557.fs1.hubspotusercontent-na1.net/hubfs/7518557/Supplier%20Documents/General%20Rules%204_4.pdf) contains no occurrence of "preliminary" in its extracted text, so the General Rules do not define the PA. The "Puro Program Annex v1.0" (https://7518557.fs1.hubspotusercontent-na1.net/hubfs/7518557/Supplier%20Documents/Puro%20CP%20Puro%20Program%20Annex%20v1.0.pdf) also has no "preliminary" occurrence.

## Q4. Does Puro publish the templates used, and does the PA reuse Facility Audit templates and documents?

### Takeaway
Yes, partly. The public Document Library carries the facility-level templates that match PA evidence in the public summaries:
- Project Description Template v2.1 (April 2026)
- Environmental and social safeguards questionnaire v2.2
- Baseline and Additionality questionnaire v2 (July 2026)
- Biomass Sourcing Criteria v1.3
- SDG Reporting Template v1.2
- Stakeholder Engagement Report v2.1
- LCA guidelines

There is no PA-specific template. I did not find an "Audit Document Index" in the Document Library. The dMRV docs state that PA and Facility Audit share mapped Documents within a monitoring period, and a public summary cites a file named "Puro Facility Audit LCA" as PA evidence.

### Cited Findings
- **Puro Document Library** (https://puro.earth/cdr-infrastructure/methodologies/document-library/). Templates listed, with version and date as shown:
  - "Project Description Template", April 2026, v2.1 — https://7518557.fs1.hubspotusercontent-na1.net/hubfs/7518557/Supplier%20Documents/Puro%20Project%20Description.docx
  - "Puro Environmental and social safeguards questionnaire", April 2026, v2.2 — https://7518557.fs1.hubspotusercontent-na1.net/hubfs/7518557/Supplier%20Documents/Puro_Env_&_Soc_Assess.docx
  - "Baseline and Additionality Assessment" (questionnaire), July 2026, v2 — https://7518557.fs1.hubspotusercontent-na1.net/hubfs/7518557/Puro%20Baseline%20and%20Additionality%20Questionnaire%20-%20v2.0.docx
  - "Biomass Sourcing Criteria", September 2026, v1.3 — https://7518557.fs1.hubspotusercontent-na1.net/hubfs/7518557/Clarification/Puro%20Biomass%20Sourcing%20Criteria%20v1.3.pdf
  - "SDG Assessment Requirements", March 2024, v1.0 (older)
  - "SDG Reporting Template", April 2026, v1.2
  - "SDG Proposal Template", January 2024, v1 (older)
  - "Stakeholder Engagement Requirements", May 2024, v1.1 (older)
  - "Puro Stakeholder Engagement Report", April 2026, v2.1
  - "Life cycle assessment (LCA) in the Puro Standard" guidelines, March 2023 (older)
  - "Puro Standard General Rules", May 2026, v4.4
  - "Puro Program Annex", May 2026, v1
  - The page has no PA document; "Preliminary Assessment" appears only as a menu link.
  - Source: [Document Library](https://puro.earth/cdr-infrastructure/methodologies/document-library/)
- **Not in the library.** The Document Library page I read listed no "Audit Document Index", no facility audit checklist, no production equipment questionnaire and no MRV plan template. — [Document Library](https://puro.earth/cdr-infrastructure/methodologies/document-library/)
- **Shared documents.** "Preliminary Assessments share the same Documents with Facility Audits ... completing it for the Preliminary Assessment automatically applies it to the Facility Audit" (same monitoring period). — [Applying Frameworks](https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/applying-frameworks); "the data produced in the Preliminary Assessment can be reused in the Facility Audit." — [Workflows overview](https://docs.api.puro.earth/dmrv/guides/workflows-overview)
- **Reuse in practice.** PA summary 181 lists a Project Description, a Baseline and Additionality Questionnaire (v1.9, an older version than the library's current v2), SDG Reporting, a Puro Stakeholder Engagement Report and "Puro Facility Audit LCA_June_2025" as evidence reviewed. These are the same document types as the Document Library's facility templates. — [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181)
- **In-platform templates.** In dMRV Connect, each Document carries its own "guidance and templates" (`GET /v0/documents/{id}`), and Evidence Templates (`GET /v0/evidence-templates`) define CSV columns. Both need authentication. — [Configuring Documents](https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/configuring-documents)

### Inferences
- The PA uses a subset of the Facility Audit document set (Project Description, baseline/additionality, sourcing, equipment, MRV/LCA plans, SDG, stakeholder and safeguards), assessed at design stage. That subset is consistent with the dMRV statement that documents are mapped between the PA and Facility Audit frameworks.
- The "Audit Document Index" may be a document distributed inside MyPuro or the audit workflow rather than on the public library. I did not verify this.

### Gaps
- I did not locate an "Audit Document Index" (.xlsx) publicly, and I did not search the methodology-specific pages (Biochar 2025 etc.) for it.
- I did not download or read the templates' contents.
- There is no public mapping of which Facility Audit documents the PA framework uses for each methodology.

## Q5. What is public and what is login-only, and is there a document suitable for an AI knowledge base?

### Takeaway
Public: the dMRV Connect guide pages (undated), the dMRV OpenAPI JSON (structure only, no PA contents), the puro.earth marketing pages, the Document Library templates, and the per-facility PA Public Summary PDFs with full criteria tables. Login-only: MyPuro, the framework catalogue (PA principles, sections, controls and documents via the API), document guidance and templates inside the platform, evidence templates, and the confidential extended PA Report. Puro publishes no standalone "Preliminary Assessment requirements" document. The best public reference for "what a PA is and requires" is a combination of the docs.api pages (definition and workflow) and one or more PA Public Summary PDFs (criteria and grading). The summaries cover Biochar 2022 v3 only.

### Cited Findings
- **Public, no login:**
  - "Applying Frameworks", https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/applying-frameworks
  - "Frameworks", https://docs.api.puro.earth/dmrv/frameworks
  - "Overview" (workflows), https://docs.api.puro.earth/dmrv/guides/workflows-overview
  - "Glossary", https://docs.api.puro.earth/dmrv/concepts/glossary
  - "Submitting Audit Packages", https://docs.api.puro.earth/dmrv/guides/submitting-data/submitting-audit-packages
  - OpenAPI JSON, https://docs.api.puro.earth/dmrv-api.json (Last-Modified 26 Nov 2026)
  - "Preliminary assessment for new projects - Puro.earth", https://puro.earth/products/preliminary-assessment/
  - "Carbon credit certification for suppliers - Puro.earth", https://puro.earth/certify-your-carbon-removal
  - PA Public Summary PDFs: https://my.puro.earth/website/listing/audit_pdf/181 (assessed 10/10/2025) and https://registry.api.puro.earth/website/listing/audit_pdf/126 (assessed 2025-01-20)
  - Document Library templates, https://puro.earth/cdr-infrastructure/methodologies/document-library/
  - Source: [Applying Frameworks](https://docs.api.puro.earth/dmrv/guides/setting-up-monitoring-periods/applying-frameworks); [Frameworks](https://docs.api.puro.earth/dmrv/frameworks); [dmrv-api.json](https://docs.api.puro.earth/dmrv-api.json); [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181); [PA Public Summary 126](https://registry.api.puro.earth/website/listing/audit_pdf/126)
- **Login or credentials required:**
  - All dMRV Connect endpoints: "All our API endpoints require you to be authenticated". Access comes through Puro onboarding or a dMRV Partner sharing access via the MyPuro Portal. — [dMRV overview](https://docs.api.puro.earth/dmrv/overview)
  - The MyPuro portal at https://my.puro.earth/web/login/. — [MyPuro product page](https://puro.earth/products/mypuro/)
  - The extended PA Report is "confidential". — [PA Public Summary 181](https://my.puro.earth/website/listing/audit_pdf/181)
- **No API changelog.** The API release notes have no dMRV Connect entries. The latest entries are MyPuro API (15 April 2026) and Registry Connect (7 October 2026). — [Release notes feed](https://docs.api.puro.earth/blog/feed.json)

### Inferences
- For a knowledge base:
  - The "Applying Frameworks" and "Workflows overview" pages are short, public and authoritative for the PA's definition, placement in the journey, and document sharing with the Facility Audit.
  - A PA Public Summary PDF is the only public source listing the actual criteria, the three requirement levels and the listing rule.
  - Both summaries are supplier-specific, though public, and both are Biochar Edition 2022 v3. Puro's dMRV Connect has no PA framework for Biochar 2022 and offers one for Biochar 2025, so the current Biochar 2025 PA criteria may differ. Treat the summaries as an older or representative example, not the current framework.
- The authoritative current PA checklist for a given methodology could be pulled from the authenticated API, by walking frameworks → principles → sections → controls → documents, if the organisation has dMRV Connect credentials.

### Gaps
- No public Puro document titled as a Preliminary Assessment guide, checklist or requirements was found.
- The docs.api pages have no dates, so I cannot say when the PA framework was added to dMRV Connect.
- I did not verify whether the PA Public Summary URLs are stable or listed from the facilities page (https://puro.earth/certified-carbon-credits/facilities/), which I did not read.
