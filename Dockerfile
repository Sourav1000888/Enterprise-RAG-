#Backend
FROM python:3.12.7 AS backend

WORKDIR /app

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/
COPY worker/ ./worker/

EXPOSE 7860

CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","7860"]


#Frontend
FROM nginx:alpine AS frontend

COPY static/ /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]