FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/nginx.conf
RUN mkdir -p /etc/nginx/certs /var/log/nginx
EXPOSE 80 443
CMD ["nginx", "-g", "daemon off;"]
