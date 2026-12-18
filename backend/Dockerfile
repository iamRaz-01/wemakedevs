# Build from repo root: docker build -f backend/Dockerfile -t shaadi-solver-lambda .
FROM public.ecr.aws/lambda/python:3.12

WORKDIR ${LAMBDA_TASK_ROOT}

# Copy pure-Python solver package & install with OR-Tools
COPY solver/ /tmp/solver/
RUN pip install --no-cache-dir /tmp/solver && rm -rf /tmp/solver

# Copy backend handlers, repositories, and AWS boto3 dependency
COPY backend/pyproject.toml /tmp/backend/pyproject.toml
COPY backend/handlers/ ${LAMBDA_TASK_ROOT}/handlers/
COPY backend/repositories/ ${LAMBDA_TASK_ROOT}/repositories/
COPY backend/shared/ ${LAMBDA_TASK_ROOT}/shared/
COPY backend/lambda_router.py ${LAMBDA_TASK_ROOT}/lambda_router.py
RUN pip install --no-cache-dir boto3 pydantic && rm -rf /tmp/backend

# Seed data for initial event bootstrap/reset inside Lambda
COPY web/mock/event.json ${LAMBDA_TASK_ROOT}/seed/event.json
COPY web/mock/solved-plan.json ${LAMBDA_TASK_ROOT}/seed/solved-plan.json

CMD ["lambda_router.handler"]
