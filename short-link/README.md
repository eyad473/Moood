# aboreiban.pages.dev — short links

Static Cloudflare Pages project that only redirects. No database, no Functions.

| Short link | Goes to |
|---|---|
| `aboreiban.pages.dev/ahali` | residents portal (login) |
| `aboreiban.pages.dev/register` | family registration form |
| `aboreiban.pages.dev/update` | family update form |
| `aboreiban.pages.dev/update/<family id>` | update form with the ID filled in |

Deploy: Cloudflare dashboard → Workers & Pages → Create → Pages → Upload assets,
project name `aboreiban`, upload this folder. Or connect the Git repository with
root directory `short-link`, no build command, output directory `/`.
