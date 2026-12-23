/* Roles of the system */
const ROLES={guard:'Guard',gps:'GPS team',safety:'Safety team',qad:'QAD team',sales:'Sales team',marketing:'Marketing team',gate:'Call to Gate',admin:'Admin'};
const PRIO=['Normal','High','Urgent'];
/* A User ID signs in as <user id>@ID_DOMAIN (guards may have no email). Our own company domain.
   KEEP THIS THE SAME AS ID_DOMAIN IN supabase/functions/admin-users/index.ts, or users cannot sign in with their User ID. */
const ID_DOMAIN='vms.tavishinfotech.com';
/* User ID: 3 to 40 characters, only a-z, 0-9, dot, _ and -. Same rule in the admin-users function and the database. */
const USER_ID_RULE=/^[a-z0-9._-]{3,40}$/;
/* No sample data: the admin adds parking, units, gates, products and users by hand in the portal. */
