# ZombieBox Backend - Documentación

| Documento | Para qué sirve |
|-----------|----------------|
| [../README.md](../README.md) | Puesta en marcha y comandos |
| [NAKAMA_RUNTIME.md](./NAKAMA_RUNTIME.md) | Guía de implementación prevista. Incluye partes que aún no existen |
| [Integración con Nakama](https://github.com/rubenhig/ZombieBox/blob/develop/docs/nakama-integration.md) | Diseño de la integración entre cliente, servidor y backend |
| [Roadmap](https://github.com/rubenhig/ZombieBox/blob/develop/docs/roadmap.md) | Hitos y forma de trabajar |

## Estado actual

- **Existe:** Docker Compose, dos RPC (`getServerForMatch` con datos fijos y `getUserStats`) y un hook de matchmaking.
- **No existe todavía:** orquestador, `reportMatchEnd`, clasificaciones, tests y scripts de despliegue.
- **No compila:** ver la [issue #3](https://github.com/rubenhig/ZombieBox-backend/issues/3).

El diseño está pendiente de revisar en la [issue #2](https://github.com/rubenhig/ZombieBox-backend/issues/2).
