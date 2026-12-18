# Shaadi Seating Solver Backend

Lambda-style handlers + Repository layer (`InMemoryRepo` locally, `DynamoDBRepo` when `STORAGE_BACKEND=dynamodb`) + FastAPI local dev server.

## Run Locally (`http://localhost:8000`, zero AWS credentials)

```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\backend
..\solver\.venv\Scripts\uvicorn.exe local_server:app --reload --port 8000
```

## Run Handler & API Tests

```powershell
cd c:\Users\admin\Desktop\MyBuilds\wemakedevs\backend
..\solver\.venv\Scripts\pytest.exe -v
```
