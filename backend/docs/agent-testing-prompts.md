# Diagram Agent Testing Prompts

Use this file to manually test the canvas diagram agent. Start each section on a fresh canvas when testing creation quality. For revision prompts, run the follow-up immediately after the creation prompt so the agent has context and existing shapes to edit.

## What To Watch

- Shapes should appear incrementally, not only after the full response finishes.
- The loading bubble should show the active todo/status instead of three dots.
- Arrows should connect to the intended shapes.
- Text should fit inside nodes without obvious overlap.
- Review should run until the model stops requesting review or emits completion.
- Follow-up edits should modify existing shapes rather than redrawing everything.

## Easy Prompts

1. Draw a simple three-step login flow: user enters email, verifies code, lands on dashboard.

2. Create a basic client-server-database architecture diagram with arrows showing request and response flow.

3. Draw a linear onboarding process with four labeled steps: Sign up, Choose plan, Invite team, Start project.

4. Create a simple mind map for learning Python, with branches for syntax, data structures, functions, files, and testing.

5. Draw a basic CI/CD pipeline: developer commit, GitHub Actions, tests, build, deploy.

6. Create a small flowchart for password reset, including success and failure paths.

7. Draw a simple data flow from mobile app to API to database to analytics dashboard.

8. Create a two-column comparison diagram: monolith vs microservices.

## Easy Follow-Up Prompts

1. Make the diagram cleaner and align everything horizontally.

2. Increase spacing between the nodes so the arrows are easier to read.

3. Add short labels to each arrow explaining what data moves between steps.

4. Move the database below the API and center it.

5. Make the failure path red and the success path green.

## Medium Prompts

1. Draw a production-grade RAG pipeline with document ingestion, chunking, embeddings, vector database, retriever, reranker, prompt builder, LLM, and answer with citations.

2. Create a Kubernetes deployment architecture with users, ingress, API service, worker service, Redis, Postgres, object storage, and observability.

3. Draw an event-driven order processing system with checkout, payment service, message broker, inventory service, fulfillment service, email service, and audit log.

4. Create a layered web application architecture showing browser, Next.js frontend, FastAPI backend, auth provider, database, object storage, and background jobs.

5. Draw a machine learning training pipeline from raw data to feature store, training, evaluation, model registry, deployment, monitoring, and retraining trigger.

6. Create a secure OAuth login sequence diagram between user, frontend, auth provider, backend API, and database.

7. Draw a multi-tenant SaaS architecture with tenant routing, API gateway, app services, shared database, tenant isolation, billing, and metrics.

8. Create a data warehouse ELT pipeline with source systems, ingestion, raw zone, transformations, marts, BI dashboards, and data quality checks.

## Medium Follow-Up Prompts

1. Add a separate observability lane with logs, metrics, traces, and alerts.

2. Group related components into labeled boundaries.

3. Add failure handling paths for retries, dead-letter queue, and alerting.

4. Convert this into a left-to-right architecture diagram with clear layers.

5. Review the diagram visually and fix any overlaps, disconnected arrows, or cramped text.

## Hard Prompts

1. Draw a detailed production-grade RAG system for enterprise search. Include ingestion connectors, OCR, document parser, chunking strategy, embedding service, vector index, metadata store, access-control filter, hybrid retrieval, reranking, prompt assembly, LLM gateway, citation generation, cache, feedback loop, evaluation, monitoring, and admin dashboard.

2. Create a complex real-time chat architecture. Include web/mobile clients, websocket gateway, presence service, message service, fanout workers, Kafka, Redis, Postgres, media storage, push notifications, moderation service, analytics pipeline, and observability.

3. Draw a distributed video processing pipeline. Include upload, object storage, job queue, transcoding workers, thumbnail generation, metadata extraction, CDN publishing, moderation, status callbacks, retries, dead-letter queue, and monitoring.

4. Create a zero-trust internal platform architecture. Include identity provider, device posture, policy engine, service mesh, workload identity, API gateway, audit logs, secrets manager, SIEM, and admin controls.

5. Draw a modern lakehouse architecture with streaming ingestion, batch ingestion, bronze/silver/gold layers, schema registry, catalog, query engine, ML feature store, BI layer, governance, and lineage.

6. Create a multi-region active-active architecture for a SaaS app. Include global load balancer, regional app clusters, regional databases, replication, conflict handling, cache, object storage replication, failover, and observability.

7. Draw an agentic coding assistant architecture. Include chat UI, context collector, repository index, planning agent, code editing tools, test runner, review agent, sandbox, diff viewer, and approval gates.

8. Create a payment processing architecture with checkout, fraud detection, payment gateway, ledger, reconciliation, refunds, webhooks, event bus, reporting, and compliance/audit boundaries.

## Hard Follow-Up Prompts

1. Improve the visual hierarchy: make core request flow prominent and supporting systems secondary.

2. Split the diagram into three labeled zones: user-facing, platform services, and data/observability.

3. Add numbered flow markers so the execution order is clear.

4. Add security boundaries and trust zones.

5. Review the canvas and fix layout issues until the diagram looks production ready.

## Complex Stress Prompts

1. Create a full architecture diagram for an AI learning canvas app. Include browser canvas, chat assistant, file uploads, auth, backend API, LangGraph orchestrator, diagram agent, quiz agent, animation agent, object storage, SQL database, vector database, job queue, websocket progress stream, observability, and deployment infrastructure.

2. Draw an end-to-end incident response workflow for a cloud platform. Include alert trigger, on-call routing, triage, dashboards, logs, traces, rollback decision, mitigation, customer comms, postmortem, action items, and follow-up tracking.

3. Create a detailed architecture for a fintech transaction platform. Include mobile app, API gateway, auth, risk engine, transaction service, ledger service, payment rail integrations, reconciliation, notification service, reporting warehouse, audit log, compliance review, and disaster recovery.

4. Draw a complete MLOps platform for deploying many models. Include dataset registry, feature store, experiment tracking, training orchestration, evaluation, approval workflow, model registry, canary deployment, online serving, batch scoring, drift monitoring, rollback, and governance.

5. Create a production-grade e-commerce platform diagram. Include storefront, search, catalog, cart, checkout, payment, inventory, recommendations, order management, warehouse integration, customer notifications, analytics, fraud detection, and admin tools.

## Review Loop Test Prompts

1. Draw a dense architecture diagram, then review it and fix any overlaps or unreadable labels.

2. Create a RAG pipeline with many components and make sure the final diagram has no crossing arrows where avoidable.

3. Draw a multi-lane sequence diagram and review whether every arrow points to the correct participant.

4. Create a complex system diagram and keep reviewing it until it looks clean and balanced.

5. Review the current canvas only. Do not add new concepts unless needed. Fix visual errors, disconnected arrows, text overflow, and poor spacing.

## Existing Shape Revision Tests

Run these after any generated diagram exists.

1. Make the diagram more compact without overlapping anything.

2. Convert this diagram from vertical layout to horizontal layout.

3. Add a monitoring and alerting section to the existing architecture.

4. Rename vague labels to more specific production-grade labels.

5. Add missing failure paths and retry handling.

6. Highlight the critical path from user request to final response.

7. Move secondary services to the bottom and keep the main flow centered.

8. Delete redundant nodes and simplify the diagram.

## Negative / Edge Case Prompts

1. Explain what a RAG pipeline is without changing the canvas.

2. Make only the selected shapes larger and leave everything else unchanged.

3. Align only the selected shapes vertically.

4. Delete the arrows that are not connected to anything.

5. If the canvas is empty, ask me what kind of diagram I want instead of drawing anything.

6. Create a diagram with exactly five nodes and no more than four arrows.

7. Add a note explaining the biggest bottleneck in this architecture.

8. Review the diagram and only send a message if it already looks good.

## Scoring Checklist

Score each run from 1 to 5:

- Incremental streaming: shapes appear before the final response.
- Correctness: components match the prompt.
- Layout: spacing, alignment, and grouping are clear.
- Connectivity: arrows connect the intended shapes.
- Text quality: labels are concise and readable.
- Review behavior: visual review improves the diagram and stops when done.
- Revision behavior: follow-ups edit existing shapes instead of recreating everything.
