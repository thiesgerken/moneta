use moneta::{cli, config::Config, graphql};

use dotenvy::dotenv;
use log::{LevelFilter, debug};
use simplelog::{ColorChoice, TermLogger, TerminalMode};
use tokio::runtime::Builder;

pub fn initialize_logging(verbosity: i8) {
    let level = match verbosity {
        -1 => LevelFilter::Warn,
        0 => LevelFilter::Info,
        1 => LevelFilter::Debug,
        n => {
            if n > 0 {
                LevelFilter::Trace
            } else {
                LevelFilter::Error
            }
        }
    };

    let mut log_config = simplelog::ConfigBuilder::new();

    // log_config.add_filter_ignore_str("html5ever");
    // log_config.add_filter_ignore_str("hyper");
    // log_config.add_filter_ignore_str("reqwest");
    // log_config.add_filter_ignore_str("selectors");
    // log_config.add_filter_allow_str("moneta");

    // stderr, all of it: stdout is where `export` and `schema` write their documents, and
    // a log line in there corrupts the file it was redirected into
    TermLogger::init(
        level,
        log_config.build(),
        TerminalMode::Stderr,
        ColorChoice::Auto,
    )
    .expect("logging is initialized once");
}

fn main() {
    dotenv().ok();

    let runtime = Builder::new_multi_thread()
        .thread_name("moneta-main")
        .enable_all()
        .build()
        .unwrap();

    runtime.block_on(async {
        let matches = cli::build().get_matches();
        let settings_builder = config::ConfigBuilder::<config::builder::DefaultState>::default()
            .add_source(config::Environment::with_prefix("moneta").separator("__"))
            .set_override_option(
                "verbosity",
                matches
                    .get_one::<u8>("verbosity")
                    .map(|x| *x as i64)
                    .filter(|&x| x != 0),
            )
            .unwrap();

        let settings = settings_builder.build().expect("unable to parse settings");
        let config = settings
            .try_deserialize::<Config>()
            .expect("unable to parse settings into Config struct");

        initialize_logging(config.verbosity);
        debug!("config={:?}", config);

        // before the database is touched: dumping the schema does not need one, and needing
        // one is exactly what makes regenerating frontend/schema.graphql awkward
        if matches.subcommand_matches("schema").is_some() {
            println!("{}", graphql::sdl());
            return;
        }

        moneta::migrate(&config.database.url)
            .await
            .expect("error migrating the database");

        let pool =
            moneta::pool(&config.database.url, "moneta").expect("error connecting to the database");

        if let Some(sub_matches) = matches.subcommand_matches("user") {
            cli::user::handle(pool, sub_matches).await;
        } else if let Some(sub_matches) = matches.subcommand_matches("api-key") {
            if let Err(error) = cli::api_key::handle(pool, sub_matches).await {
                eprintln!("Could not create API key: {error}");
                std::process::exit(1);
            }
        } else if let Some(sub_matches) = matches.subcommand_matches("account") {
            cli::account::handle(pool, sub_matches).await;
        } else if let Some(sub_matches) = matches.subcommand_matches("periodic") {
            cli::periodic::handle(pool, sub_matches).await;
        } else if matches.subcommand_matches("export").is_some() {
            cli::export::handle(pool).await;
        } else if matches.subcommand_matches("import").is_some() {
            cli::import::handle(pool).await;
        } else if matches.subcommand_matches("serve").is_some() {
            graphql::handle(config, pool).await;
        } else {
            cli::build()
                .print_long_help()
                .expect("unable to print help");
            println!();
        }
    });
}
