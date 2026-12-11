package com.onawear.store;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import javax.imageio.ImageIO;

import org.bson.Document;
import org.springframework.core.io.FileSystemResource;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationOperation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import static com.onawear.store.ApiFailure.*;
import static com.onawear.store.Models.*;

@RestController
@RequestMapping("/api")
class CatalogController {
    private static final String RECENT = "recentlyViewedCategory";
    private final Store store;
    private final Inventory inventory;
    private final StoreSettings settings;

    CatalogController(Store store, Inventory inventory, StoreSettings settings) {
        this.store = store;
        this.inventory = inventory;
        this.settings = settings;
    }

    record Card(String id, String name, long price, String image, boolean soldOut) {}
    record OptionView(String id, String color, String size, int available, boolean active) {}
    record Detail(Product product, List<OptionView> options) {}
    record ProductEdit(Long version, String code, String name, String categoryId, String brand, List<String> keywords,
                       long price, List<ProductImage> images, String description, String material, String care,
                       String shippingInfo, String measurementMethod, List<Measurement> measurements,
                       Boolean published, List<OptionEdit> options) {}
    record OptionEdit(String id, String code, String color, String size, Boolean active) {}
    record Adjustment(Integer delta, String reason, Long version) {}
    record CategoryInput(String id, String name) {}
    record CampaignInput(String name, String image, List<String> productIds, Instant startsAt,
                         Instant endsAt, boolean published) {}
    record AdminProduct(Product product, List<Option> options) {}
    record Page<T>(List<T> items, int page, int size, long total) {}
    record CatalogResult(List<Card> items, int page, int size, long total, boolean searchPrompt) {}

    @GetMapping("/categories")
    List<Category> categories() {
        return store.mongo.find(Query.query(new Criteria()).with(Sort.by("name", "_id")), Category.class);
    }

    @PostMapping("/admin/categories")
    @ResponseStatus(HttpStatus.CREATED)
    Category addCategory(@RequestBody CategoryInput input) {
        Category category = new Category();
        category.id = slug(input.id());
        category.name = required(input.name(), 80, "카테고리");
        return store.insert(category);
    }

    @GetMapping("/campaigns/{slug}")
    Map<String, Object> campaign(@PathVariable String slug) {
        Campaign campaign = campaignVisible(slug);
        return Map.of("campaign", campaign, "status", campaignStatus(campaign), "fallback", "/products");
    }

    @PutMapping("/admin/campaigns/{slug}")
    Campaign editCampaign(@PathVariable String slug, @RequestBody CampaignInput input) {
        if (input.startsAt() == null || input.endsAt() == null || !input.startsAt().isBefore(input.endsAt())) {
            throw invalid("INVALID_CAMPAIGN_WINDOW", "기획전 기간을 확인해 주세요.");
        }
        String id = slug(slug);
        Campaign campaign = store.get(Campaign.class, id);
        if (campaign == null) campaign = new Campaign();
        campaign.id = id;
        campaign.name = required(input.name(), 120, "기획전 이름");
        campaign.image = optional(input.image(), 500, "기획전 이미지");
        campaign.startsAt = input.startsAt();
        campaign.endsAt = input.endsAt();
        campaign.published = input.published();
        campaign.productIds = input.productIds() == null ? List.of() : input.productIds().stream().distinct().toList();
        if (campaign.productIds.size() > 200) throw invalid("TOO_MANY_PRODUCTS", "기획전 상품은 200개까지 등록할 수 있습니다.");
        campaign.productIds.forEach(productId -> store.require(Product.class, productId));
        return store.save(campaign);
    }

    @GetMapping("/products")
    CatalogResult products(@RequestParam(required = false) String q,
            @RequestParam(required = false) String category, @RequestParam(required = false) String campaign,
            @RequestParam(required = false) Long minPrice, @RequestParam(required = false) Long maxPrice,
            @RequestParam(required = false) String color, @RequestParam(required = false) String size,
            @RequestParam(defaultValue = "false") boolean inStock, @RequestParam(required = false) String sort,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "24") int pageSize) {
        validatePage(page, pageSize);
        if ((minPrice != null && minPrice < 0) || (maxPrice != null && (maxPrice < 0
                || (minPrice != null && maxPrice < minPrice)))) throw invalid("INVALID_PRICE", "가격 범위를 확인해 주세요.");
        String term = optional(q, 120, "검색어");
        if (q != null && term.isEmpty()) return new CatalogResult(List.of(), page, pageSize, 0, true);
        List<AggregationOperation> pipeline = new ArrayList<>();
        Document match = new Document("published", true);
        if (category != null) match.put("categoryId", category);
        if (campaign != null) {
            Campaign collection = campaignVisible(campaign);
            if (!campaignStatus(collection).equals("ACTIVE")) return new CatalogResult(List.of(), page, pageSize, 0, false);
            match.put("_id", new Document("$in", collection.productIds));
        }
        if (minPrice != null || maxPrice != null) {
            Document price = new Document();
            if (minPrice != null) price.put("$gte", minPrice);
            if (maxPrice != null) price.put("$lte", maxPrice);
            match.put("price", price);
        }
        pipeline.add(stage("$match", match));
        if (!term.isEmpty()) searchStages(pipeline, term);
        pipeline.add(stage("$lookup", new Document("from", "product_options").append("localField", "_id")
                .append("foreignField", "productId").append("as", "options")));
        Document available = new Document("$and", List.of(new Document("$eq", List.of("$$option.active", true)),
                new Document("$gt", List.of("$$option.stock", "$$option.reserved"))));
        pipeline.add(stage("$set", new Document("soldOut", new Document("$eq", List.of(countOptions(List.of(available)), 0)))));
        if (color != null || size != null || inStock) {
            List<Document> conditions = new ArrayList<>();
            conditions.add(new Document("$eq", List.of("$$option.active", true)));
            if (color != null) conditions.add(new Document("$eq", List.of("$$option.color", literal(color))));
            if (size != null) conditions.add(new Document("$eq", List.of("$$option.size", literal(size))));
            if (inStock) conditions.add(available);
            pipeline.add(stage("$match", new Document("$expr", new Document("$gt", List.of(countOptions(conditions), 0)))));
        }
        Document ordering = switch (sort == null ? (q == null ? "newest" : "relevance") : sort) {
            case "newest" -> new Document("createdAt", -1);
            case "price-asc" -> new Document("price", 1);
            case "price-desc" -> new Document("price", -1);
            case "relevance" -> new Document("relevance", -1);
            default -> throw invalid("INVALID_SORT", "정렬 기준을 확인해 주세요.");
        };
        ordering.put("_id", 1);
        pipeline.add(stage("$facet", new Document("items", List.of(new Document("$sort", ordering),
                new Document("$skip", (long) (page - 1) * pageSize), new Document("$limit", pageSize),
                new Document("$project", new Document("name", 1).append("price", 1).append("images", 1).append("soldOut", 1))))
                .append("total", List.of(new Document("$count", "count")))));
        Document result = store.mongo.aggregate(Aggregation.newAggregation(pipeline), "products", Document.class)
                .getUniqueMappedResult();
        if (result == null) return new CatalogResult(List.of(), page, pageSize, 0, false);
        List<Card> items = result.getList("items", Document.class).stream().map(item -> {
            List<Document> images = item.getList("images", Document.class, List.of());
            return new Card(item.getString("_id"), item.getString("name"), ((Number) item.get("price")).longValue(),
                    images.isEmpty() ? "" : images.getFirst().getString("url"), item.getBoolean("soldOut"));
        }).toList();
        List<Document> totals = result.getList("total", Document.class);
        long total = totals.isEmpty() ? 0 : ((Number) totals.getFirst().get("count")).longValue();
        return new CatalogResult(items, page, pageSize, total, false);
    }

    private void searchStages(List<AggregationOperation> pipeline, String term) {
        Pattern pattern = Pattern.compile(Pattern.quote(term), Pattern.CASE_INSENSITIVE);
        pipeline.add(stage("$lookup", new Document("from", "categories").append("localField", "categoryId")
                .append("foreignField", "_id").append("as", "categoryDoc")));
        Document name = new Document("name", pattern);
        Document brand = new Document("brand", pattern);
        Document category = new Document("categoryDoc.name", pattern);
        Document keyword = new Document("keywords", pattern);
        pipeline.add(stage("$match", new Document("$or", List.of(name, brand, category, keyword))));
        Document nameMatch = regex("$name", pattern);
        Document brandMatch = regex("$brand", pattern);
        Document categoryMatch = regex(new Document("$arrayElemAt", List.of("$categoryDoc.name", 0)), pattern);
        pipeline.add(stage("$set", new Document("relevance", new Document("$switch",
                new Document("branches", List.of(new Document("case", nameMatch).append("then", 3),
                        new Document("case", new Document("$or", List.of(brandMatch, categoryMatch))).append("then", 2)))
                        .append("default", 1)))));
    }

    private Document regex(Object field, Pattern pattern) {
        return new Document("$regexMatch", new Document("input", new Document("$ifNull", List.of(field, "")))
                .append("regex", pattern));
    }

    private Document countOptions(List<Document> conditions) {
        return new Document("$size", new Document("$filter", new Document("input", "$options")
                .append("as", "option").append("cond", new Document("$and", conditions))));
    }

    private Document literal(String text) {
        return new Document("$literal", text);
    }

    private AggregationOperation stage(String name, Document value) {
        return context -> new Document(name, value);
    }

    @GetMapping("/products/{id}")
    Detail detail(@PathVariable String id, HttpServletRequest request) {
        Product product = visible(id);
        request.getSession().setAttribute(RECENT, product.categoryId);
        return new Detail(product, options(id).stream().filter(option -> option.active)
                .map(option -> new OptionView(option.id, option.color, option.size, option.available(), true)).toList());
    }

    @GetMapping("/products/{id}/recommendations")
    List<Card> productRecommendations(@PathVariable String id) {
        return recommendations(visible(id).categoryId, id);
    }

    @GetMapping("/recommendations/home")
    List<Card> homeRecommendations(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return recommendations(session == null ? null : (String) session.getAttribute(RECENT), null);
    }

    private List<Card> recommendations(String category, String excluded) {
        Document projected = new Document("productId", "$lines.productId")
                .append("units", new Document("$subtract", List.of("$lines.quantity",
                        new Document("$add", List.of("$lines.cancelled", "$lines.returned")))));
        List<AggregationOperation> salesStages = List.of(
                stage("$match", new Document("createdAt", new Document("$gte",
                        java.util.Date.from(Instant.now().minus(settings.recommendationDays(), ChronoUnit.DAYS))))),
                context -> new Document("$unwind", "$lines"),
                stage("$match", new Document("lines.sourceRequestId", null)),
                stage("$project", projected),
                stage("$group", new Document("_id", "$productId").append("units", new Document("$sum", "$units"))));
        Map<String, Long> units = new java.util.HashMap<>();
        for (Document sale : store.mongo.aggregate(Aggregation.newAggregation(salesStages), "orders", Document.class)) {
            units.put(sale.getString("_id"), ((Number) sale.get("units")).longValue());
        }
        List<String> available = store.mongo.find(Query.query(Criteria.where("active").is(true)
                .andOperator(Criteria.expr(() -> new Document("$gt", List.of("$stock", "$reserved"))))), Option.class)
                .stream().map(option -> option.productId).distinct().toList();
        return store.list(Product.class, Criteria.where("published").is(true).and("_id").in(available))
                .stream().filter(product -> !product.id.equals(excluded))
                .sorted(Comparator.<Product, Boolean>comparing(product -> product.categoryId.equals(category)).reversed()
                        .thenComparing(product -> units.getOrDefault(product.id, 0L), Comparator.reverseOrder())
                        .thenComparing(product -> product.createdAt, Comparator.reverseOrder()).thenComparing(product -> product.id))
                .limit(settings.recommendationLimit()).map(product -> new Card(product.id, product.name, product.price,
                        product.images.isEmpty() ? "" : product.images.getFirst().url(), false)).toList();
    }

    @GetMapping("/admin/products")
    Page<AdminProduct> adminProducts(@RequestParam(required = false) String q,
            @RequestParam(required = false) String category, @RequestParam(required = false) Boolean published,
            @RequestParam(required = false) Boolean soldOut, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "24") int pageSize) {
        validatePage(page, pageSize);
        Criteria criteria = new Criteria();
        if (category != null) criteria.and("categoryId").is(category);
        if (published != null) criteria.and("published").is(published);
        if (q != null && !q.isBlank()) {
            Pattern term = Pattern.compile(Pattern.quote(optional(q, 120, "검색어")), Pattern.CASE_INSENSITIVE);
            criteria.orOperator(Criteria.where("name").regex(term), Criteria.where("code").regex(term));
        }
        if (soldOut != null) {
            List<String> stocked = store.mongo.find(Query.query(Criteria.where("active").is(true).andOperator(
                    Criteria.expr(() -> new Document("$gt", List.of("$stock", "$reserved"))))), Option.class)
                    .stream().map(option -> option.productId).distinct().toList();
            if (soldOut) criteria.and("_id").nin(stocked);
            else criteria.and("_id").in(stocked);
        }
        Query query = Query.query(criteria);
        long total = store.mongo.count(query, Product.class);
        query.with(Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.asc("_id"))).skip((long) (page - 1) * pageSize).limit(pageSize);
        List<AdminProduct> result = store.mongo.find(query, Product.class).stream()
                .map(product -> new AdminProduct(product, options(product.id))).toList();
        return new Page<>(result, page, pageSize, total);
    }

    @GetMapping("/admin/products/{id}")
    AdminProduct adminProduct(@PathVariable String id) {
        return new AdminProduct(store.require(Product.class, id), options(id));
    }

    @PostMapping("/admin/products")
    @ResponseStatus(HttpStatus.CREATED)
    AdminProduct createProduct(@RequestBody ProductEdit input, HttpServletRequest request) {
        return editProduct(null, input, AuthController.actor(request));
    }

    @PatchMapping("/admin/products/{id}")
    AdminProduct updateProduct(@PathVariable String id, @RequestBody ProductEdit input, HttpServletRequest request) {
        return editProduct(id, input, AuthController.actor(request));
    }

    private AdminProduct editProduct(String id, ProductEdit input, String actor) {
        if (input.price() < 1 || input.price() > 100_000_000) throw invalid("INVALID_PRICE", "판매가를 확인해 주세요.");
        return store.atomic(() -> {
            Product product = id == null ? new Product() : store.require(Product.class, id);
            if (id != null && (input.version() == null || product.version != input.version())) {
                throw conflict("VERSION_CONFLICT", "상품의 최신 정보를 다시 불러와 주세요.", product.version);
            }
            boolean wasPublished = product.published;
            product.code = required(input.code(), 80, "상품 코드");
            product.name = required(input.name(), 150, "상품명");
            product.categoryId = store.require(Category.class, required(input.categoryId(), 80, "카테고리")).id;
            product.brand = optional(input.brand(), 120, "브랜드");
            product.keywords = input.keywords() == null ? List.of() : input.keywords().stream()
                    .map(keyword -> required(keyword, 80, "검색 키워드")).distinct().limit(50).toList();
            product.price = input.price();
            product.images = input.images() == null ? List.of() : input.images().stream()
                    .map(image -> new ProductImage(required(image.url(), 500, "상품 이미지"),
                            optional(image.wornSize(), 40, "착용 사이즈"))).limit(30).toList();
            product.description = optional(input.description(), 12000, "상품 설명");
            product.material = optional(input.material(), 2000, "소재");
            product.care = optional(input.care(), 2000, "세탁 안내");
            product.shippingInfo = optional(input.shippingInfo(), 4000, "배송 안내");
            product.measurementMethod = optional(input.measurementMethod(), 2000, "실측 방법");
            product.measurements = input.measurements() == null ? List.of() : List.copyOf(input.measurements());
            for (Measurement measurement : product.measurements) {
                required(measurement.size(), 50, "실측 사이즈");
                if (measurement.dimensions() == null || measurement.dimensions().isEmpty()
                        || measurement.dimensions().values().stream().anyMatch(value -> value == null || !Double.isFinite(value) || value <= 0)) {
                    throw invalid("INVALID_MEASUREMENT", "부위별 실측값을 확인해 주세요.");
                }
            }
            if (id != null && input.published() != null) product.published = input.published();
            product.updatedAt = Instant.now();
            product.version++;
            if (input.options() != null) {
                if (input.options().size() > 200) throw invalid("TOO_MANY_OPTIONS", "옵션은 200개까지 등록할 수 있습니다.");
                for (OptionEdit edit : input.options()) saveOption(product.id, edit);
            }
            List<Option> options = options(product.id);
            if (product.published && (product.images.isEmpty() || product.description.isEmpty() ||
                    product.material.isEmpty() || product.care.isEmpty() || product.shippingInfo.isEmpty()
                    || options.stream().noneMatch(option -> option.active))) {
                throw invalid("PRODUCT_INCOMPLETE", "공개하려면 이미지, 소개, 소재, 세탁·배송 안내와 활성 옵션을 등록해 주세요.");
            }
            if (id == null) store.insert(product);
            else store.save(product);
            if (wasPublished != product.published) {
                store.audit("PRODUCT", product.id, actor, String.valueOf(wasPublished), String.valueOf(product.published), "", "");
            }
            return new AdminProduct(product, options);
        });
    }

    private void saveOption(String productId, OptionEdit edit) {
        boolean creating = edit.id() == null;
        Option option = creating ? new Option() : store.require(Option.class, edit.id());
        if (!creating && !productId.equals(option.productId)) throw missing();
        String color = required(edit.color(), 50, "색상");
        String size = required(edit.size(), 50, "사이즈");
        if (!creating && (!color.equals(option.color) || !size.equals(option.size))) {
            throw invalid("OPTION_IDENTITY", "다른 색상·사이즈는 새 옵션으로 등록해 주세요.");
        }
        option.productId = productId;
        option.code = required(edit.code(), 80, "옵션 코드");
        option.color = color;
        option.size = size;
        if (edit.active() != null) option.active = edit.active();
        option.version++;
        if (creating) store.insert(option);
        else store.save(option);
    }

    @GetMapping("/admin/inventory")
    Page<Option> inventory(@RequestParam(required = false) String productId, @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "24") int pageSize) {
        validatePage(page, pageSize);
        Criteria criteria = new Criteria();
        if (productId != null) criteria.and("productId").is(productId);
        if (q != null && !q.isBlank()) {
            Pattern term = Pattern.compile(Pattern.quote(optional(q, 120, "검색어")), Pattern.CASE_INSENSITIVE);
            List<String> products = store.list(Product.class, Criteria.where("name").regex(term)).stream()
                    .map(product -> product.id).toList();
            criteria.orOperator(Criteria.where("code").regex(term), Criteria.where("productId").in(products));
        }
        Query query = Query.query(criteria);
        long total = store.mongo.count(query, Option.class);
        return new Page<>(store.mongo.find(query.with(Sort.by("code", "_id")).skip((long) (page - 1) * pageSize)
                .limit(pageSize), Option.class), page, pageSize, total);
    }

    @GetMapping("/admin/inventory/{id}/adjustments")
    Page<StockMovement> adjustmentHistory(@PathVariable String id, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "24") int pageSize) {
        store.require(Option.class, id);
        validatePage(page, pageSize);
        Query query = Query.query(Criteria.where("optionId").is(id));
        long total = store.mongo.count(query, StockMovement.class);
        return new Page<>(store.mongo.find(query.with(Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("_id")))
                .skip((long) (page - 1) * pageSize).limit(pageSize), StockMovement.class), page, pageSize, total);
    }

    @PostMapping("/admin/inventory/{id}/adjustments")
    Option adjust(@PathVariable String id, @RequestBody Adjustment input, HttpServletRequest request) {
        if (input.delta() == null || input.delta() == 0 || input.delta() < -1_000_000 || input.delta() > 1_000_000) {
            throw invalid("INVALID_ADJUSTMENT", "조정 수량을 확인해 주세요.");
        }
        String actor = AuthController.actor(request);
        String reason = required(input.reason(), 500, "조정 사유");
        return store.atomic(() -> {
            Option option = store.require(Option.class, id);
            if (input.version() == null || option.version != input.version()) {
                throw conflict("VERSION_CONFLICT", "최신 재고를 확인해 주세요.", option);
            }
            return inventory.change(option, input.delta(), 0, "ADJUSTMENT", id, actor, reason);
        });
    }

    @PostMapping("/admin/images")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, String> upload(@RequestParam MultipartFile file) throws IOException {
        String extension;
        try (var input = ImageIO.createImageInputStream(file.getInputStream())) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalid("INVALID_IMAGE", "JPEG 또는 PNG 이미지를 올려 주세요.");
            var reader = readers.next();
            try {
                reader.setInput(input);
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                extension = switch (format) {
                    case "jpeg", "jpg" -> "jpg";
                    case "png" -> "png";
                    default -> throw invalid("INVALID_IMAGE", "JPEG 또는 PNG 이미지를 올려 주세요.");
                };
                long pixels = (long) reader.getWidth(0) * reader.getHeight(0);
                if (pixels > 40_000_000 || pixels < 1) throw invalid("INVALID_IMAGE", "이미지 크기를 확인해 주세요.");
            } finally {
                reader.dispose();
            }
        } catch (IOException failure) {
            throw invalid("INVALID_IMAGE", "이미지 파일을 읽을 수 없습니다.");
        }
        String name = UUID.randomUUID() + "." + extension;
        Path directory = Files.createDirectories(Path.of(settings.imageDirectory()).toAbsolutePath());
        try (var input = file.getInputStream()) {
            Files.copy(input, directory.resolve(name));
        }
        return Map.of("url", "/api/images/" + name);
    }

    @GetMapping("/images/{name}")
    ResponseEntity<FileSystemResource> image(@PathVariable String name) {
        if (!name.matches("[a-f0-9-]{36}\\.(jpg|png)")) throw missing();
        Path file = Path.of(settings.imageDirectory()).resolve(name);
        if (!Files.isRegularFile(file)) throw missing();
        return ResponseEntity.ok().contentType(name.endsWith(".png") ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG)
                .body(new FileSystemResource(file));
    }

    @GetMapping("/support")
    Map<String, Object> support() {
        return Map.of("email", settings.supportEmail(), "hours", settings.supportHours(), "shippingRegion", "대한민국",
                "shippingFee", settings.shippingFee(), "estimatedDelivery", "출고 후 영업일 기준 2~5일",
                "returnDays", settings.returnDays(), "returnFee", settings.returnFee(), "orderLookup", "/mypage");
    }

    private Product visible(String id) {
        Product product = store.require(Product.class, id);
        if (!product.published) throw missing();
        return product;
    }

    private Campaign campaignVisible(String id) {
        Campaign campaign = store.require(Campaign.class, id);
        if (!campaign.published) throw missing();
        return campaign;
    }

    private String campaignStatus(Campaign campaign) {
        Instant now = Instant.now();
        if (now.isBefore(campaign.startsAt)) return "UPCOMING";
        return now.isBefore(campaign.endsAt) ? "ACTIVE" : "ENDED";
    }

    private List<Option> options(String productId) {
        return store.mongo.find(Query.query(Criteria.where("productId").is(productId)).with(Sort.by("color", "size")), Option.class);
    }

    private String slug(String raw) {
        String id = required(raw, 80, "식별자");
        if (!id.matches("[a-z0-9]+(?:-[a-z0-9]+)*")) throw invalid("INVALID_SLUG", "영문 소문자, 숫자와 하이픈을 사용해 주세요.");
        return id;
    }

    static void validatePage(int page, int size) {
        if (page < 1 || page > 100_000 || size < 1 || size > 100) throw invalid("INVALID_PAGE", "페이지 값을 확인해 주세요.");
    }
}
