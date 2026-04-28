# 撰寫 Makefile

# 顯示所有指令
help:
	@echo "可用的指令:"
	@echo "make deploy-stg        - 部署到 Staging 環境"
	@echo "make deploy-prd        - 部署到 Production 環境 (AWS S3)"
	@echo "make deploy-pages-prd  - 部署到 Production 環境 (Cloudflare Pages)"

get-version:
	@VERSION=$$(jq -r '.version' package.json); \
	read -p "請輸入版本號 (留空為$$VERSION): " input_version; \
	if [ ! -z "$$input_version" ]; then \
		jq --arg new_version "$$input_version" '.version = $$new_version' package.json > package.tmp.json && mv package.tmp.json package.json; \
		export VERSION=$$input_version; \
	else \
		export VERSION=$$VERSION; \
	fi; \
	echo "使用的版本號: $$VERSION"

# 部署到 Staging 環境
# deploy-stg: get-version
# 	npm run build:staging
# 	@test -f dist/spa/robots.txt || echo "User-agent: *\nDisallow: /" > dist/spa/robots.txt #不會覆蓋原有robots.txt
# 	@git log -1 --pretty=format:'{"hash": "%H", "message": "%s", "date": "%cd"}' --date=format:'%a %b %d %H:%M:%S %Y %z' > dist/spa/version.json
# 	aws s3 sync dist/spa s3://preview-example.twodot.com.tw --profile twodot --delete

deploy-prd: get-version
	npm run build:production
	@test -f dist/spa/robots.txt || echo "User-agent: *\nDisallow: /" > dist/spa/robots.txt #不會覆蓋原有robots.txt
	@if git rev-parse --git-dir > /dev/null 2>&1; then \
		git log -1 --pretty=format:'{"hash": "%H", "message": "%s", "date": "%cd"}' --date=format:'%a %b %d %H:%M:%S %Y %z' > dist/spa/version.json; \
	else \
		echo "{\"hash\": \"no-git\", \"message\": \"$$(jq -r '.version' package.json)\", \"date\": \"$$(date)\"}" > dist/spa/version.json; \
	fi
	aws s3 sync dist/spa s3://bobble-cat.web-interactive.org --delete
	aws s3 website s3://bobble-cat.web-interactive.org --index-document index.html --error-document index.html
	curl -X POST "https://api.cloudflare.com/client/v4/zones/$(CF_ZONE_ID)/purge_cache" \
		-H "Authorization: Bearer $(CF_API_TOKEN)" \
		-H "Content-Type: application/json" \
		--data '{"purge_everything":true}'
