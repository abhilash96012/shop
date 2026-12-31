# Connect Supabase (Free Cloud Database & Multi-Phone Login)

Takes ~3 minutes and works on any Android phone over mobile data.

## Step 1: Create a Free Supabase Project
1. Go to https://supabase.com and sign in.
2. Click **New project**, pick a name (e.g. `smart-shop`), set a database password, and click **Create new project**.

## Step 2: Run the Table & Security SQL
1. In your Supabase project, open **SQL Editor → New query**.
2. Paste the entire contents of `supabase/schema.sql` and click **Run**.

## Step 3: Copy Your Project URL & Anon Key
1. Go to **Project Settings → API** (or **Data API**).
2. Copy:
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - **anon / public key** (starts with `eyJ...` or `sb_publishable_...`)

## Step 4: Connect the App (Pick Either Option)
- **Option A — In the App (fastest for testing):**
  Open **More → Settings → Cloud**, paste your **Project URL** and **Anon Key**, tap **Save & Connect**, then **Create Cloud Account** (or **Sign In**).
- **Option B — Using `.env` (best for Vercel / Lovable / permanent deploys):**
  Create a `.env` file in the project root (or set Environment Variables in Vercel/Lovable):
  ```env
  VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
  VITE_SUPABASE_ANON_KEY=YOUR_ANON_PUBLIC_KEY
  ```

## Step 5: Sync Across Phones
1. On Phone 1, tap **Push to Cloud** (saves all your shop data under your login).
2. On Phone 2, open the app, connect the same Supabase project, sign in with the same email & password, and tap **Pull from Cloud**.
