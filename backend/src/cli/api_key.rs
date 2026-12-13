use std::error::Error;

use chrono::{DateTime, FixedOffset};
use clap::{Arg, ArgAction, ArgMatches, Command};

use crate::api_keys::{self, ApiKeyAccess};
use crate::queries;

pub fn build() -> Command {
    Command::new("api-key")
        .about("API keys for machine clients")
        .subcommand_required(true)
        .subcommand(
            Command::new("create")
                .about("Create a read-write key and print its secret once on stdout")
                .arg(
                    Arg::new("user")
                        .long("user")
                        .required(true)
                        .help("login name of the existing owner"),
                )
                .arg(
                    Arg::new("name")
                        .long("name")
                        .required(true)
                        .help("label shown on the owner's API keys page"),
                )
                .arg(
                    Arg::new("read-only")
                        .long("read-only")
                        .action(ArgAction::SetTrue)
                        .help("allow queries only"),
                )
                .arg(
                    Arg::new("expires")
                        .long("expires")
                        .value_name("timestamp")
                        .value_parser(DateTime::parse_from_rfc3339)
                        .help("RFC 3339 expiry, e.g. 2031-01-01T00:00:00Z (default: never)"),
                ),
        )
}

pub async fn handle(pool: crate::Pool, matches: &ArgMatches) -> Result<(), Box<dyn Error>> {
    let args = matches
        .subcommand_matches("create")
        .expect("required by clap");
    let username = args.get_one::<String>("user").expect("required by clap");
    let name = args.get_one::<String>("name").expect("required by clap");
    let access = if args.get_flag("read-only") {
        ApiKeyAccess::Read
    } else {
        ApiKeyAccess::Write
    };
    let expires_at = args
        .get_one::<DateTime<FixedOffset>>("expires")
        .map(DateTime::to_utc);
    let conn = &mut pool.get().await?;
    let user = queries::query_user_by_name(conn, username)
        .await?
        .ok_or_else(|| format!("Unknown user: {username}"))?;
    let created = api_keys::create(conn, user.id, name, access, expires_at)
        .await
        .map_err(|error| error.message().to_owned())?;
    println!("{}", created.token);
    Ok(())
}
