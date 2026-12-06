// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
    site: 'https://docs.keel-go.dev',
    integrations: [
        starlight({
            title: 'Keel',
            logo: {
                src: './src/assets/keel-logo.svg',
                replacesTitle: false,
            },
            favicon: '/favicon.svg',
            customCss: ['./src/styles/custom.css'],
            defaultLocale: 'en',
            locales: {
                en: { label: 'English'},
                es: { label: 'Español', lang: 'es'},
            },
            head: [
                {
                    tag: 'link',
                    attrs: {
                        rel: 'stylesheet',
                        href: 'https://cdn.slicesoft.dev/design-system/ss-design-system-v1.0.3/css/_variables.css',
                    },
                },
                {
                    tag: 'link',
                    attrs: {
                        rel: 'preconnect',
                        href: 'https://fonts.googleapis.com',
                    },
                },
                {
                    tag: 'link',
                    attrs: {
                        rel: 'preconnect',
                        href: 'https://fonts.gstatic.com',
                        crossorigin: 'anonymous',
                    },
                },
                {
                    tag: 'link',
                    attrs: {
                        rel: 'stylesheet',
                        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
                    },
                },
            ],
            social: [
                { icon: 'github', label: 'GitHub', href: 'https://github.com/slice-soft/ss-keel-core' },
                { icon: 'discord', label: 'Discord', href: 'https://discord.gg/JTTXyX5cEQ' },
            ],
            editLink: {
                baseUrl: 'https://github.com/slice-soft/ss-keel-docs/edit/main/',
            },
            lastUpdated: true,
            sidebar: [
                {
                    label: 'Guides',
                    translations: { es: 'Guías' },
                    items: [
                        { label: 'Getting Started',   translations: { es: 'Primeros Pasos' },           slug: 'guides/getting-started' },
                        { label: 'Architecture',      translations: { es: 'Arquitectura' },             slug: 'guides/architecture' },
                        { label: 'Configuration',     translations: { es: 'Configuración' },            slug: 'guides/configuration' },
                        { label: 'Controllers',       translations: { es: 'Controladores' },            slug: 'guides/controllers' },
                        { label: 'Modules',           translations: { es: 'Módulos' },                  slug: 'guides/modules' },
                        { label: 'Persistence',       translations: { es: 'Persistencia' },             slug: 'guides/persistence' },
                        { label: 'Error Handling',    translations: { es: 'Manejo de Errores' },        slug: 'guides/error-handling' },
                        { label: 'Authentication',    translations: { es: 'Autenticación' },            slug: 'guides/authentication' },
                        { label: 'OpenAPI & Swagger', translations: { es: 'OpenAPI y Swagger' },        slug: 'guides/openapi' },
                        { label: 'Logger',            translations: { es: 'Registro (Logger)' },        slug: 'guides/logger' },
                        { label: 'Testing',           translations: { es: 'Pruebas' },                  slug: 'guides/testing' },
                    ],
                },
                {
                    label: 'CLI',
                    items: [
                        { label: 'Overview',          translations: { es: 'Visión general' },           slug: 'cli/overview' },
                        { label: 'Installation',      translations: { es: 'Instalación' },              slug: 'cli/installation' },
                        { label: 'Quick Start',       translations: { es: 'Inicio Rápido' },            slug: 'cli/quickstart' },
                        { label: 'new command',       translations: { es: 'Comando new' },              slug: 'cli/new' },
                        { label: 'init command',      translations: { es: 'Comando init' },             slug: 'cli/init' },
                        { label: 'generate command',  translations: { es: 'Comando generate' },         slug: 'cli/generate' },
                        { label: 'add command',       translations: { es: 'Comando add' },              slug: 'cli/add' },
                        { label: 'addon command',     translations: { es: 'Comando addon' },            slug: 'cli/addon' },
                        { label: 'run command',       translations: { es: 'Comando run' },              slug: 'cli/run' },
                        { label: 'doctor command',    translations: { es: 'Comando doctor' },           slug: 'cli/doctor' },
                        { label: 'env command',       translations: { es: 'Comando env' },              slug: 'cli/env' },
                        { label: 'upgrade command',   translations: { es: 'Comando upgrade' },          slug: 'cli/upgrade' },
                        { label: 'telemetry command', translations: { es: 'Comando telemetry' },        slug: 'cli/telemetry' },
                        { label: 'Shell Completion',  translations: { es: 'Autocompletado' },           slug: 'cli/completion' },
                        { label: 'Troubleshooting',   translations: { es: 'Resolución de problemas' },  slug: 'cli/troubleshooting' },
                    ],
                },
                {
                    label: 'Addons',
                    collapsed: true,
                    items: [
                        { label: 'Overview',       translations: { es: 'Resumen' },        slug: 'addons/overview' },
                        { label: 'Ecosystem',      translations: { es: 'Ecosistema' },     slug: 'addons/ecosystem' },
                        { label: 'Databases',      translations: { es: 'Bases de datos' }, items: [
                            { label: 'ss-keel-gorm', items: [
                                { label: 'Home',          translations: { es: 'Inicio' },         slug: 'addons/ss-keel-gorm' },
                                { label: 'Overview',      translations: { es: 'Resumen' },        slug: 'addons/ss-keel-gorm/overview' },
                                { label: 'Installation',  translations: { es: 'Instalacion' },    slug: 'addons/ss-keel-gorm/installation' },
                                { label: 'Configuration', translations: { es: 'Configuracion' },  slug: 'addons/ss-keel-gorm/configuration' },
                                { label: 'Examples',      translations: { es: 'Ejemplos' },       slug: 'addons/ss-keel-gorm/examples' },
                            ]},
                            { label: 'ss-keel-mongo', items: [
                                { label: 'Home',          translations: { es: 'Inicio' },         slug: 'addons/ss-keel-mongo' },
                                { label: 'Overview',      translations: { es: 'Resumen' },        slug: 'addons/ss-keel-mongo/overview' },
                                { label: 'Installation',  translations: { es: 'Instalacion' },    slug: 'addons/ss-keel-mongo/installation' },
                                { label: 'Configuration', translations: { es: 'Configuracion' },  slug: 'addons/ss-keel-mongo/configuration' },
                                { label: 'Examples',      translations: { es: 'Ejemplos' },       slug: 'addons/ss-keel-mongo/examples' },
                            ]},
                        ]},
                        { label: 'Cache',          items: [
                            { label: 'ss-keel-redis', items: [
                                { label: 'Home',          translations: { es: 'Inicio' },         slug: 'addons/ss-keel-redis' },
                                { label: 'Overview',      translations: { es: 'Resumen' },        slug: 'addons/ss-keel-redis/overview' },
                                { label: 'Installation',  translations: { es: 'Instalacion' },    slug: 'addons/ss-keel-redis/installation' },
                                { label: 'Configuration', translations: { es: 'Configuracion' },  slug: 'addons/ss-keel-redis/configuration' },
                                { label: 'Examples',      translations: { es: 'Ejemplos' },       slug: 'addons/ss-keel-redis/examples' },
                            ]},
                        ]},
                        { label: 'Authentication', translations: { es: 'Autenticación' },  items: [
                            { label: 'ss-keel-jwt', items: [
                                { label: 'Home',          translations: { es: 'Inicio' },         slug: 'addons/ss-keel-jwt' },
                                { label: 'Overview',      translations: { es: 'Resumen' },        slug: 'addons/ss-keel-jwt/overview' },
                                { label: 'Installation',  translations: { es: 'Instalacion' },    slug: 'addons/ss-keel-jwt/installation' },
                                { label: 'Configuration', translations: { es: 'Configuracion' },  slug: 'addons/ss-keel-jwt/configuration' },
                                { label: 'Examples',      translations: { es: 'Ejemplos' },       slug: 'addons/ss-keel-jwt/examples' },
                            ]},
                            { label: 'ss-keel-oauth', items: [
                                { label: 'Home',          translations: { es: 'Inicio' },         slug: 'addons/ss-keel-oauth' },
                                { label: 'Overview',      translations: { es: 'Resumen' },        slug: 'addons/ss-keel-oauth/overview' },
                                { label: 'Installation',  translations: { es: 'Instalacion' },    slug: 'addons/ss-keel-oauth/installation' },
                                { label: 'Configuration', translations: { es: 'Configuracion' },  slug: 'addons/ss-keel-oauth/configuration' },
                                { label: 'Examples',      translations: { es: 'Ejemplos' },       slug: 'addons/ss-keel-oauth/examples' },
                            ]},
                        ]},
                        { label: 'Observability',   translations: { es: 'Observabilidad' }, items: [
                            { label: 'ss-keel-devpanel', items: [
                                { label: 'Home',          translations: { es: 'Inicio' },         slug: 'addons/ss-keel-devpanel' },
                                { label: 'Overview',      translations: { es: 'Resumen' },        slug: 'addons/ss-keel-devpanel/overview' },
                                { label: 'Installation',  translations: { es: 'Instalacion' },    slug: 'addons/ss-keel-devpanel/installation' },
                                { label: 'Configuration', translations: { es: 'Configuracion' },  slug: 'addons/ss-keel-devpanel/configuration' },
                                { label: 'Examples',      translations: { es: 'Ejemplos' },       slug: 'addons/ss-keel-devpanel/examples' },
                            ]},
                            { label: 'ss-keel-otel', items: [
                                { label: 'Home',          translations: { es: 'Inicio' },         slug: 'addons/ss-keel-otel' },
                                { label: 'Overview',      translations: { es: 'Resumen' },        slug: 'addons/ss-keel-otel/overview' },
                                { label: 'Installation',  translations: { es: 'Instalacion' },    slug: 'addons/ss-keel-otel/installation' },
                                { label: 'Configuration', translations: { es: 'Configuracion' },  slug: 'addons/ss-keel-otel/configuration' },
                                { label: 'Examples',      translations: { es: 'Ejemplos' },       slug: 'addons/ss-keel-otel/examples' },
                            ]},
                        ]},
                        { label: 'Jobs',           translations: { es: 'Tareas' },         items: [
                            { label: 'ss-keel-cron', slug: 'addons/ss-keel-cron' },
                        ]},
                        { label: 'Communication',  translations: { es: 'Comunicación' },   items: [
                            { label: 'ss-keel-mail', slug: 'addons/ss-keel-mail' },
                        ]},
                    ],
                },
                {
                    label: 'Migrations',
                    translations: { es: 'Migraciones' },
                    items: [
                        { label: 'Overview',            translations: { es: 'Resumen' },                 slug: 'migrations' },
                        { label: 'ss-keel-core v0.13',  translations: { es: 'ss-keel-core v0.13' },      slug: 'migrations/ss-keel-core-0-13' },
                        { label: 'ss-keel-otel v1.3',   translations: { es: 'ss-keel-otel v1.3' },       slug: 'migrations/ss-keel-otel-1-3' },
                        { label: 'ss-keel-gorm v1.8',   translations: { es: 'ss-keel-gorm v1.8' },       slug: 'migrations/ss-keel-gorm-1-8' },
                        { label: 'ss-keel-mongo / redis', translations: { es: 'ss-keel-mongo / redis' }, slug: 'migrations/ss-keel-mongo-redis-tracing' },
                        { label: 'ss-keel-core v0.17',  translations: { es: 'ss-keel-core v0.17' },      slug: 'migrations/ss-keel-core-0-17' },
                        { label: 'keel CLI v1.28',      translations: { es: 'CLI keel v1.28' },          slug: 'migrations/keel-cli-1-28' },
                        { label: 'keel CLI v1.25',      translations: { es: 'CLI keel v1.25' },          slug: 'migrations/keel-cli-1-25' },
                        { label: 'keel CLI v1.24',      translations: { es: 'CLI keel v1.24' },          slug: 'migrations/keel-cli-1-24' },
                    ],
                },
                {
                    label: 'Reference',
                    translations: { es: 'Referencia' },
                    autogenerate: { directory: 'reference' },
                },
                {
                    label: 'Community',
                    translations: { es: 'Comunidad' },
                    items: [
                        { label: 'Overview', translations: { es: 'Resumen' }, slug: 'community/overview' },
                    ],
                },
            ],
        }),
    ],
});
