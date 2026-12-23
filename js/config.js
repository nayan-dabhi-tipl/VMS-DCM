/* Roles of the system */
const ROLES={guard:'Guard',gps:'GPS team',safety:'Safety team',qad:'QAD team',sales:'Sales team',marketing:'Marketing team',gate:'Call to Gate',admin:'Admin'};
const PRIO=['Normal','High','Urgent'];
/* A User ID signs in as <user id>@ID_DOMAIN (guards may have no email). Our own company domain.
   KEEP THIS THE SAME AS ID_DOMAIN IN supabase/functions/admin-users/index.ts, or users cannot sign in with their User ID. */
const ID_DOMAIN='vms.tavishinfotech.com';
/* User ID: 3 to 40 characters, only a-z, 0-9, dot, _ and -. Same rule in the admin-users function and the database. */
const USER_ID_RULE=/^[a-z0-9._-]{3,40}$/;

/* Product list from the client: unit, gate, type, products. Loaded only when the admin asks for it. */
const CLIENT_LIST=[['Unit-01','MG-1','out','Hydrogen|HCL|CSL|Dilute Sulphuric acid|Sodium Hypochlorite|Fly Ash|Sodium Sulphate|SCRAP|Bottom Ash'],
['Unit-01','MG-1','in','Sulphuric Acid|Furnace Oil|Engineering Store|Store Material|Biomass|Aluminium Ingots|SODA ASH|LIME STONE|AROMATIC SOLVENT'],
['Unit-01','MG-2','out','Chlorine|(EXPORT)Flakes|(EXPORT)ALCP'],['Unit-01','MG-2','in','Coal - Body|Coal - Hydrolic|ECR|Lignite'],
['Unit-01','MG-3','out','Flakes|ALCP|Glycerine|ECH|H2O2 tanker|Sludge(HW)|(EXPORT)H2O2 IBC|H2O2 IBC'],['Unit-01','MG-3','in','Crude Glycerine'],
['Unit-2 (Plot 917)','Plot 917 gate','in','Salt - domestic'],
['Unit-4','Unit-4 gate','out','SHRIRAM CALCIUM CHLORIDE 1000 KG|SHRIRAM CALCIUM CHLORIDE 25 KG|Sludge|FLY - ASH|Hypo|Ash Dross'],
['Unit-4','Unit-4 gate','in','SAND|Packaging material Vehicle|Wooden pallets vehicle|Cooling tower chemicals vehicle|Chlorine|Aluminium|Packaging Bags|Graphite Tubes|Caustic 32%|Limestone|Spent HCl|Virgin HCl|Lime-Hydrated|Flocculation Agent|COAL IMPORTED_LCV_INDO']];
