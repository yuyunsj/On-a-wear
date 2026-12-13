package com.onawear.store;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.mongodb.core.query.Query;

import static com.onawear.store.Models.*;

@Configuration
class SampleCatalogBootstrap {
    @Bean
    ApplicationRunner sampleCatalog(Store store,
            @Value("${store.seed-sample-data:false}") boolean seed) {
        return args -> seed(store, seed);
    }

    static void seed(Store store, boolean seed) {
        if (!seed || store.mongo.count(new Query(), Product.class) != 0) return;

        for (String entry : List.of("상의|tops", "하의|bottoms", "아우터|outer", "신발|shoes", "잡화|accessories")) {
            String[] values = entry.split("\\|");
            Category category = new Category();
            category.id = values[1];
            category.name = values[0];
            store.insert(category);
        }

        List<Product> products = List.of(
                product("atelier-shirt", "아틀리에 오버핏 셔츠", "tops", "On-a-wear", 89000L, 109000L,
                        "바스락한 코튼 혼방으로 완성한 여유로운 셔츠입니다. 단독으로도 레이어드에도 잘 어울립니다.",
                        "코튼 70%, 나일론 30%", "찬물 단독 세탁 후 그늘 건조해 주세요.", "주문 후 1~2영업일 내 출고됩니다.", "오프화이트"),
                product("seoul-stripe-knit", "서울 스트라이프 니트", "tops", "Maison 24", 79000L, null,
                        "잔잔한 스트라이프와 부드러운 촉감이 돋보이는 데일리 니트입니다.", "울 30%, 아크릴 70%",
                        "드라이클리닝을 권장하며 옷걸이 대신 접어 보관해 주세요.", "평일 오후 2시 이전 주문은 당일 출고됩니다.", "네이비"),
                product("daily-hoodie", "데일리 루프백 후디", "tops", "Common Ground", 69000L, 82000L,
                        "도톰한 루프백 원단과 깔끔한 실루엣의 사계절 후디입니다.", "면 100%", "뒤집어 세탁망에 넣고 찬물 세탁해 주세요.",
                        "무료 배송, 결제 후 2~3영업일 내 출고됩니다.", "멜란지 그레이"),
                product("wide-denim", "오브 와이드 데님", "bottoms", "On-a-wear", 119000L, null,
                        "허리부터 밑단까지 자연스럽게 떨어지는 논스트레치 와이드 데님입니다.", "면 100%",
                        "이염 방지를 위해 뒤집어 단독 세탁해 주세요.", "예약 상품으로 3~5영업일 내 출고됩니다.", "인디고"),
                product("utility-cargo", "시티 유틸리티 카고 팬츠", "bottoms", "Field Notes", 99000L, 119000L,
                        "입체 포켓과 가벼운 립스탑 소재로 일상과 여행에 모두 적합합니다.", "면 65%, 나일론 35%",
                        "미지근한 물에 중성세제로 세탁해 주세요.", "평일 기준 2영업일 내 출고됩니다.", "카키"),
                product("pleated-skirt", "모노 플리츠 스커트", "bottoms", "Atelier N", 109000L, null,
                        "촘촘한 플리츠가 움직임마다 우아한 실루엣을 만드는 미디 스커트입니다.", "폴리에스터 100%",
                        "플리츠 형태 유지를 위해 드라이클리닝해 주세요.", "주문 제작 옵션은 5~7영업일이 소요됩니다.", "블랙"),
                product("wool-coat", "시그니처 핸드메이드 울 코트", "outer", "Ligne Seoul", 249000L, 299000L,
                        "입체적인 어깨선과 수작업 마감으로 오래 입을 수 있는 겨울 코트입니다.", "울 90%, 캐시미어 10%",
                        "전문 드라이클리닝 후 통풍이 되는 곳에 보관해 주세요.", "부피 상품으로 주문 후 2~3영업일 내 출고됩니다.", "차콜"),
                product("utility-jacket", "라이트 유틸리티 재킷", "outer", "Field Notes", 139000L, null,
                        "가벼운 발수 원단과 실용적인 포켓을 갖춘 간절기 재킷입니다.", "나일론 100%",
                        "오염 부위만 부분 세탁하고 건조기 사용을 피해 주세요.", "결제 후 1~2영업일 내 출고됩니다.", "스톤"),
                product("light-blouson", "에어 라이트 블루종", "outer", "Common Ground", 129000L, 159000L,
                        "가벼운 무게감과 탄탄한 립 조직으로 봄부터 초여름까지 활용하기 좋습니다.", "나일론 85%, 폴리우레탄 15%",
                        "찬물 손세탁 후 옷걸이에 걸어 자연 건조해 주세요.", "평일 기준 2영업일 내 출고됩니다.", "버터 옐로우"),
                product("cloud-sneaker", "클라우드 러너 스니커즈", "shoes", "Cumulus", 149000L, null,
                        "도심 보행을 위한 쿠셔닝과 통기성 메쉬를 조합한 라이트 러너입니다.", "메쉬, 합성가죽, 고무",
                        "부드러운 브러시로 먼지를 털고 물세탁은 피해 주세요.", "사이즈 교환 배송비는 3,000원입니다.", "오프화이트"),
                product("leather-loafer", "소프트 레더 로퍼", "shoes", "Ligne Seoul", 179000L, 219000L,
                        "유연한 천연 가죽과 낮은 굽으로 출근부터 주말까지 편안한 로퍼입니다.", "천연 소가죽, 고무",
                        "가죽 전용 크림을 소량 사용하고 습기를 피해 보관해 주세요.", "주문 후 2~3영업일 내 출고됩니다.", "브라운"),
                product("strap-sandal", "아틀리에 스트랩 샌들", "shoes", "Atelier N", 99000L, null,
                        "발등 스트랩을 조절할 수 있어 여름철 다양한 룩에 매치하기 좋은 샌들입니다.", "천연 소가죽, 합성고무",
                        "젖었을 때 마른 천으로 닦고 직사광선을 피해 말려 주세요.", "평일 오후 2시 이전 주문은 당일 출고됩니다.", "블랙"),
                product("canvas-bag", "데일리 캔버스 토트백", "accessories", "On-a-wear", 59000L, 69000L,
                        "노트북과 텀블러를 넉넉하게 담을 수 있는 탄탄한 캔버스 토트백입니다.", "면 100%, 소가죽",
                        "가죽 손잡이는 물기를 피하고 캔버스는 부분 세탁해 주세요.", "결제 후 1~2영업일 내 출고됩니다.", "내추럴"),
                product("silk-scarf", "서울 실크 트윌리 스카프", "accessories", "Maison 24", 69000L, null,
                        "서울의 색을 담은 그래픽을 실크 트윌 조직에 프린트한 포인트 스카프입니다.", "실크 100%",
                        "형태 유지를 위해 전문 드라이클리닝을 권장합니다.", "선물 포장 가능, 주문 후 2영업일 내 출고됩니다.", "코발트"),
                product("leather-belt", "베이직 레더 벨트", "accessories", "Ligne Seoul", 79000L, 89000L,
                        "어떤 팬츠에도 자연스럽게 어울리는 미니멀 버클의 가죽 벨트입니다.", "천연 소가죽, 황동",
                        "가죽 전용 제품으로 관리하고 물과 열을 피해 주세요.", "평일 기준 2영업일 내 출고됩니다.", "블랙"));

        for (Product product : products) {
            store.insert(product);
            addOptions(store, product);
        }

        Instant startsAt = Instant.now().minus(14, ChronoUnit.DAYS);
        Instant endsAt = Instant.now().plus(180, ChronoUnit.DAYS);
        Campaign spring = campaign("2026-ss-atelier", "2026 S/S 아틀리에 컬렉션", List.of(
                "atelier-shirt", "seoul-stripe-knit", "wide-denim", "pleated-skirt", "light-blouson", "silk-scarf"), startsAt, endsAt,
                "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=80");
        Campaign fitting = campaign("3d-fitting-pick", "360° 3D 피팅 셀렉션", List.of(
                "daily-hoodie", "utility-cargo", "utility-jacket", "cloud-sneaker", "canvas-bag", "leather-belt"), startsAt, endsAt,
                "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=1200&q=80");
        store.insert(spring);
        store.insert(fitting);
    }

    private static Product product(String id, String name, String categoryId, String brand, long price,
                                   Long originalPrice, String description, String material, String care,
                                   String shippingInfo, String accent) {
        Product product = new Product();
        product.id = id;
        product.code = "SAMPLE-" + id.toUpperCase().replace('-', '_');
        product.name = name;
        product.categoryId = categoryId;
        product.brand = brand;
        product.price = price;
        product.originalPrice = originalPrice;
        product.description = description;
        product.material = material;
        product.care = care;
        product.shippingInfo = shippingInfo;
        product.measurementMethod = "단면 기준 실측이며 측정 방법에 따라 1~2cm 오차가 있을 수 있습니다.";
        product.images = List.of(
                new ProductImage("https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1000&q=80", accent),
                new ProductImage("https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1000&q=80", "M"));
        product.measurements = List.of(
                measurement("S", 51, 55, 68, 22),
                measurement("M", 53, 57, 70, 23),
                measurement("L", 55, 59, 72, 24));
        product.keywords = List.of("데일리", "서울", "아틀리에", accent);
        product.published = true;
        product.updatedAt = Instant.now();
        return product;
    }

    private static Measurement measurement(String size, double shoulder, double chest, double length, double sleeve) {
        Map<String, Double> dimensions = new LinkedHashMap<>();
        dimensions.put("어깨", shoulder);
        dimensions.put("가슴", chest);
        dimensions.put("총장", length);
        dimensions.put("소매", sleeve);
        return new Measurement(size, dimensions);
    }

    private static void addOptions(Store store, Product product) {
        String[][] options = switch (product.id) {
            case "atelier-shirt", "seoul-stripe-knit", "daily-hoodie" -> new String[][] {
                    {"오프화이트", "S", "18"}, {"오프화이트", "M", "24"}, {"네이비", "L", "12"}};
            case "wide-denim", "utility-cargo" -> new String[][] {
                    {"인디고", "S", "10"}, {"인디고", "M", "20"}, {"블랙", "L", "8"}};
            case "pleated-skirt" -> new String[][] {
                    {"블랙", "S", "14"}, {"블랙", "M", "17"}, {"아이보리", "L", "6"}};
            case "wool-coat" -> new String[][] {
                    {"차콜", "S", "4"}, {"차콜", "M", "0"}, {"카멜", "L", "2"}};
            case "utility-jacket", "light-blouson" -> new String[][] {
                    {"스톤", "S", "9"}, {"스톤", "M", "15"}, {"블랙", "L", "7"}};
            case "cloud-sneaker" -> new String[][] {
                    {"오프화이트", "230", "9"}, {"오프화이트", "240", "13"}, {"블랙", "250", "5"}};
            case "leather-loafer" -> new String[][] {
                    {"브라운", "240", "5"}, {"브라운", "250", "8"}, {"블랙", "260", "3"}};
            case "strap-sandal" -> new String[][] {
                    {"블랙", "230", "11"}, {"블랙", "240", "0"}, {"브라운", "250", "4"}};
            case "canvas-bag" -> new String[][] {
                    {"내추럴", "FREE", "16"}, {"블랙", "FREE", "12"}};
            case "silk-scarf" -> new String[][] {
                    {"코발트", "FREE", "18"}, {"아이보리", "FREE", "9"}};
            case "leather-belt" -> new String[][] {
                    {"블랙", "S", "6"}, {"블랙", "M", "10"}, {"브라운", "L", "4"}};
            default -> throw new IllegalArgumentException("Unknown sample product: " + product.id);
        };
        for (String[] values : options) {
            Option option = new Option();
            option.id = "sample-option-" + product.id + "-" + values[0] + "-" + values[1];
            option.productId = product.id;
            option.code = "OPT-" + product.id.toUpperCase().replace('-', '_') + "-" + values[0] + "-" + values[1];
            option.color = values[0];
            option.size = values[1];
            option.stock = Integer.parseInt(values[2]);
            option.active = true;
            store.insert(option);
        }
    }

    private static Campaign campaign(String id, String name, List<String> productIds, Instant startsAt,
                                     Instant endsAt, String image) {
        Campaign campaign = new Campaign();
        campaign.id = id;
        campaign.name = name;
        campaign.productIds = productIds;
        campaign.startsAt = startsAt;
        campaign.endsAt = endsAt;
        campaign.image = image;
        campaign.published = true;
        return campaign;
    }
}
